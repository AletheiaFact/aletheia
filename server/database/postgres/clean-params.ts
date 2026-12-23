import type { SQL } from "drizzle-orm";

/**
 * Postgres stores no NUL character: text rejects the byte and jsonb rejects
 * the `\u0000` escape. jsonb also rejects an unpaired surrogate escape. Mongo
 * accepts both (it stores the surrogate as U+FFFD), so scraped pages, chat
 * messages and model output can carry them.
 *
 * Every parameter passes here on its way to the driver, whatever wrote the
 * query: a column, a raw `sql` fragment, a transaction. NUL is removed and an
 * unpaired surrogate becomes U+FFFD. Anything that uses createDrizzle is
 * covered, the backfill included.
 */

const NUL = /\0/g;

// One JSON escape at a time, so `\\u0000` (an escaped backslash followed by
// plain text) is never taken for a NUL. Alternatives: surrogate pair, NUL,
// unpaired surrogate, any other escape.
const JSON_ESCAPE =
    /\\(?:(u[dD][89abAB][\da-fA-F]{2}\\u[dD][c-fC-F][\da-fA-F]{2})|(u0000)|(u[dD][89a-fA-F][\da-fA-F]{2})|[^])/g;

/** Clean the text of a JSON document. */
export function cleanJson(json: string): string {
    return json.replace(JSON_ESCAPE, (match, pair, nul, unpaired) => {
        if (pair) return match;
        if (nul) return "";
        return unpaired ? "\\ufffd" : match;
    });
}

function cleanParam(param: unknown, isJson: boolean): unknown {
    if (typeof param === "string") {
        const text = param.includes("\0") ? param.replace(NUL, "") : param;
        return isJson ? cleanJson(text) : text;
    }
    if (Array.isArray(param)) return param.map((p) => cleanParam(p, isJson));
    return param;
}

/** Positions of the parameters a raw fragment casts to json or jsonb. */
function jsonCasts(text: string): Set<number> {
    return new Set(
        Array.from(text.matchAll(/\$(\d+)::jsonb?\b/g), (m) => Number(m[1]))
    );
}

type Dialect = {
    sqlToQuery(
        query: SQL,
        ...rest: unknown[]
    ): { sql: string; params: unknown[]; typings?: string[] };
};

/**
 * Clean the parameters of every query `db` builds. `dialect` is internal to
 * drizzle, whose version is pinned; clean-params.spec.ts fails if an upgrade
 * moves it. Placeholders of prepared statements are bound later and are not
 * covered: nothing here uses them.
 */
export function withCleanParams<T extends object>(db: T): T {
    const { dialect } = db as unknown as { dialect: Dialect };
    const sqlToQuery: Dialect["sqlToQuery"] = dialect.sqlToQuery.bind(dialect);
    dialect.sqlToQuery = (query, ...rest) => {
        const built = sqlToQuery(query, ...rest);
        const casts = jsonCasts(built.sql);
        return {
            ...built,
            params: built.params.map((param, i) =>
                cleanParam(
                    param,
                    built.typings?.[i] === "json" || casts.has(i + 1)
                )
            ),
        };
    };
    return db;
}
