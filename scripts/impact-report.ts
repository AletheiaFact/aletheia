/**
 * Impact report from a database export (#2489): stage durations, per-hub
 * numbers and the July 2026 figures, recomputed from the histories
 * collection. Reads files only; it never connects to a database.
 *
 *   yarn impact:report --input <dir> --out <dir> --source production \
 *       [--as-of 2026-12-23T00:00:00Z] [--namespace-map map.json] \
 *       [--published-at first|latest]
 *
 * <dir> holds one mongoexport file per collection, plain or gzipped:
 * reviewtasks, histories, claimreviews (required) and claims (optional),
 * as .jsonl (one document per line) or .json (--jsonArray).
 * dashboard/README.md has the export commands.
 *
 * Output: impact.json (named metrics and the reconciliation), tasks.csv
 * (one row per review task, no user ids) and provenance.json (what was
 * read, with a hash of each file).
 */
import { createHash } from "crypto";
import * as fs from "fs";
import * as path from "path";
import * as readline from "readline";
import * as zlib from "zlib";
import { z } from "zod";
import {
    buildImpactReport,
    namespaceMapErrors,
    NamespaceTypeMap,
    parseAsOf,
    TaskMetricsRecord,
    toEpochMs,
    toIso,
} from "../lib/review-task-metrics";

const ArgsSchema = z.strictObject({
    input: z.string().min(1),
    out: z.string().min(1),
    // Printed on every output so a rehearsal on a test database can never
    // pass for production figures.
    source: z.string().min(1),
    "as-of": z.string().min(1).optional(),
    "namespace-map": z.string().min(1).optional(),
    "published-at": z.enum(["first", "latest"]).optional(),
});

const RowSchema = z.record(z.string(), z.unknown());
type Row = z.output<typeof RowSchema>;

const USAGE =
    "usage: impact:report --input <dir> --out <dir> --source <label> " +
    "[--as-of <ISO date>] [--namespace-map <file.json>] [--published-at first|latest]";

function fail(message: string): never {
    console.error(message);
    process.exit(2);
}

function parseArgs(argv: string[]) {
    const raw: Record<string, string> = {};
    for (let index = 0; index < argv.length; index += 2) {
        const name = argv[index];
        const value = argv[index + 1];
        if (!name.startsWith("--") || value === undefined) {
            fail(USAGE);
        }
        raw[name.slice(2)] = value;
    }
    const parsed = ArgsSchema.safeParse(raw);
    if (!parsed.success) {
        fail(`${USAGE}\n${z.prettifyError(parsed.error)}`);
    }
    return parsed.data;
}

interface FileProvenance {
    collection: string;
    file: string | null;
    bytes: number | null;
    sha256: string | null;
    rows: number;
    unreadableLines: number;
}

const EXTENSIONS = [".jsonl.gz", ".jsonl", ".json.gz", ".json"];

function findFile(dir: string, collection: string): string | null {
    for (const extension of EXTENSIONS) {
        const candidate = path.join(dir, collection + extension);
        if (fs.existsSync(candidate)) {
            return candidate;
        }
    }
    return null;
}

function sha256(file: string): Promise<string> {
    return new Promise((resolve, reject) => {
        const hash = createHash("sha256");
        fs.createReadStream(file)
            .on("data", (chunk) => hash.update(chunk))
            .on("end", () => resolve(hash.digest("hex")))
            .on("error", reject);
    });
}

function textStream(file: string): NodeJS.ReadableStream {
    const raw = fs.createReadStream(file);
    return file.endsWith(".gz") ? raw.pipe(zlib.createGunzip()) : raw;
}

async function readAll(stream: NodeJS.ReadableStream): Promise<string> {
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
        chunks.push(Buffer.from(chunk));
    }
    return Buffer.concat(chunks).toString("utf8");
}

/** Rows of one collection, kept only when `keep` says so. */
async function readCollection(
    dir: string,
    collection: string,
    keep: (row: Row) => boolean = () => true
): Promise<{ rows: Row[]; provenance: FileProvenance }> {
    const file = findFile(dir, collection);
    const provenance: FileProvenance = {
        collection,
        file: file ? path.basename(file) : null,
        bytes: file ? fs.statSync(file).size : null,
        sha256: file ? await sha256(file) : null,
        rows: 0,
        unreadableLines: 0,
    };
    const rows: Row[] = [];
    if (!file) {
        return { rows, provenance };
    }
    const accept = (value: unknown) => {
        const parsed = RowSchema.safeParse(value);
        if (!parsed.success) {
            provenance.unreadableLines++;
            return;
        }
        provenance.rows++;
        if (keep(parsed.data)) {
            rows.push(parsed.data);
        }
    };
    const parse = (text: string): unknown => {
        try {
            return JSON.parse(text);
        } catch {
            return undefined;
        }
    };

    if (file.replace(/\.gz$/, "").endsWith(".jsonl")) {
        // Line by line: histories can be hundreds of megabytes.
        const lines = readline.createInterface({
            input: textStream(file),
            crlfDelay: Infinity,
        });
        for await (const line of lines) {
            if (line.trim()) {
                accept(parse(line));
            }
        }
    } else {
        const document = z
            .array(z.unknown())
            .safeParse(parse(await readAll(textStream(file))));
        if (!document.success) {
            fail(`${file}: expected a JSON array (mongoexport --jsonArray)`);
        }
        document.data.forEach(accept);
    }
    return { rows, provenance };
}

function readNamespaceMap(file: string | undefined): NamespaceTypeMap | undefined {
    if (!file) {
        return undefined;
    }
    let value: unknown;
    try {
        value = JSON.parse(fs.readFileSync(file, "utf8"));
    } catch (error) {
        fail(`${file}: ${error.message}`);
    }
    const parsed = z.record(z.string(), z.string()).safeParse(value);
    const errors = parsed.success
        ? namespaceMapErrors(parsed.data)
        : ["the namespace map must be an object of slug → type"];
    if (errors.length > 0) {
        fail(`${file}:\n  ${errors.join("\n  ")}`);
    }
    return value as NamespaceTypeMap;
}

/** Columns of tasks.csv: every scalar field, none of the per-person arrays. */
function csvColumns(records: TaskMetricsRecord[]): string[] {
    const columns = new Set<string>();
    for (const record of records) {
        for (const [key, value] of Object.entries(record)) {
            if (!Array.isArray(value)) {
                columns.add(key);
            }
        }
    }
    return [...columns];
}

function csvCell(value: unknown): string {
    if (value === null || value === undefined) {
        return "";
    }
    const text = String(value);
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function toCsv(records: TaskMetricsRecord[]): string {
    const columns = csvColumns(records);
    const lines = records.map((record) => {
        const fields: Record<string, unknown> = { ...record };
        return columns.map((column) => csvCell(fields[column])).join(",");
    });
    return [columns.join(","), ...lines].join("\n") + "\n";
}

/** The latest instant any row carries: the default cut-off. */
function latestInstant(collections: Row[][]): number | null {
    let latest: number | null = null;
    for (const rows of collections) {
        for (const row of rows) {
            for (const field of ["date", "createdAt", "updatedAt"]) {
                const ms = toEpochMs(row[field]);
                if (ms !== null && (latest === null || ms > latest)) {
                    latest = ms;
                }
            }
        }
    }
    return latest;
}

async function main() {
    const args = parseArgs(process.argv.slice(2));
    if (!fs.existsSync(args.input)) {
        fail(`${args.input}: no such directory`);
    }
    const namespaceMap = readNamespaceMap(args["namespace-map"]);

    const reviewTasks = await readCollection(args.input, "reviewtasks");
    const histories = await readCollection(args.input, "histories");
    const claimReviews = await readCollection(args.input, "claimreviews");
    const claims = await readCollection(args.input, "claims");
    const files = [reviewTasks, histories, claimReviews, claims].map(
        (collection) => collection.provenance
    );
    const missing = files
        .filter((file) => !file.file && file.collection !== "claims")
        .map((file) => file.collection);
    if (missing.length > 0) {
        fail(`${args.input}: no export file for ${missing.join(", ")}`);
    }

    const latest = latestInstant([
        reviewTasks.rows,
        histories.rows,
        claimReviews.rows,
    ]);
    const asOfMs = args["as-of"] ? parseAsOf(args["as-of"]) : latest;
    if (asOfMs === null) {
        fail(
            args["as-of"]
                ? `--as-of ${args["as-of"]}: not a date`
                : "the export holds no dated row; pass --as-of"
        );
    }

    const report = buildImpactReport(
        {
            reviewTasks: reviewTasks.rows as { _id: unknown }[],
            histories: histories.rows,
            claimReviews: claimReviews.rows as { _id: unknown }[],
            claims: claims.provenance.file
                ? (claims.rows as { _id: unknown }[])
                : null,
        },
        {
            asOfMs,
            namespaceMap,
            publishedAtPolicy: args["published-at"],
        }
    );

    const header = {
        source: args.source,
        asOf: report.asOf,
        asOfSource: args["as-of"]
            ? "--as-of"
            : "latest instant found in the export",
        latestInstantInExport: latest === null ? null : toIso(latest),
        generatedAt: new Date().toISOString(),
    };
    fs.mkdirSync(args.out, { recursive: true });
    const write = (name: string, content: string) =>
        fs.writeFileSync(path.join(args.out, name), content);
    write(
        "impact.json",
        JSON.stringify(
            {
                ...header,
                metrics: report.metrics,
                scopes: report.scopes,
                cohorts: report.cohorts,
                reconciliation: report.reconciliation,
            },
            null,
            1
        )
    );
    write("tasks.csv", toCsv(report.records));
    write(
        "provenance.json",
        JSON.stringify(
            {
                ...header,
                options: {
                    publishedAtPolicy: args["published-at"] ?? "first",
                    namespaceMap: namespaceMap ?? null,
                },
                files,
                counts: report.counts,
            },
            null,
            1
        )
    );

    console.log(
        JSON.stringify(
            {
                ...header,
                files: files.map(({ collection, file, rows, unreadableLines }) => ({
                    collection,
                    file,
                    rows,
                    unreadableLines,
                })),
                counts: report.counts,
                metrics: report.metrics.length,
                computed: report.metrics.filter((item) => item.value !== null)
                    .length,
                reconciliation: report.reconciliation.map(
                    ({ id, expected, computed, status }) => ({
                        id,
                        expected,
                        computed,
                        status,
                    })
                ),
            },
            null,
            1
        )
    );
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
