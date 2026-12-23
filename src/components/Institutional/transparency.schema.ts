import { z } from "zod";
import { nonEmptyText } from "../../../lib/schemas";

const localizedText = z.strictObject({
    pt: nonEmptyText(2000),
    en: nonEmptyText(2000),
});

export const FUNDING_SOURCE_KINDS = [
    "donations",
    "foundation-grant",
    "public-funding",
    "corporate",
    "earned-income",
    "in-kind",
    "other",
] as const;

const FundingSourceSchema = z.strictObject({
    id: z.string().regex(/^[a-z0-9-]+$/, { error: "Invalid source id" }),
    kind: z.enum(FUNDING_SOURCE_KINDS),
    // The funder's name. Leave it out for a category of many small
    // contributions, such as individual donations.
    name: nonEmptyText(200).optional(),
    url: z.url().optional(),
});

const FundingEntrySchema = z.strictObject({
    source: z.string(),
    // Income received from the source in the year, in `funding.currency`.
    amount: z.number().nonnegative().optional(),
});

const FundingYearSchema = z.strictObject({
    year: z.number().int().min(2000).max(2100),
    entries: z.array(FundingEntrySchema).min(1),
    accountsUrl: z.url().optional(),
});

// Publish a person here only with their consent.
const PersonSchema = z.strictObject({
    name: nonEmptyText(200),
    role: localizedText,
    // Professional background
    bio: localizedText.optional(),
});

export const TransparencyDataSchema = z
    .strictObject({
        organization: z.strictObject({
            legalName: nonEmptyText(200).optional(),
            legalForm: localizedText.optional(),
            foundedOn: z.iso.date().optional(),
        }),
        governance: z.strictObject({
            structure: localizedText.optional(),
            board: z.array(PersonSchema).min(1).optional(),
            // How and by whom editorial control is exercised
            editorialControl: localizedText.optional(),
            // Those with a significant part in the editorial output
            editorialTeam: z.array(PersonSchema).min(1).optional(),
        }),
        funding: z.strictObject({
            currency: z.literal("BRL"),
            sources: z.array(FundingSourceSchema),
            years: z.array(FundingYearSchema),
        }),
    })
    .superRefine(({ funding }, ctx) => {
        const issue = (message: string, path: (string | number)[]) =>
            ctx.addIssue({ code: "custom", message, path });
        const sourceIds = funding.sources.map((source) => source.id);
        sourceIds.forEach((id, index) => {
            if (sourceIds.indexOf(id) !== index) {
                issue(`Duplicate source "${id}"`, ["funding", "sources", index]);
            }
        });
        const years = funding.years.map(({ year }) => year);
        funding.years.forEach(({ year, entries }, yearIndex) => {
            const path = ["funding", "years", yearIndex];
            if (years.indexOf(year) !== yearIndex) {
                issue(`Duplicate year ${year}`, path);
            }
            const entrySources = entries.map((entry) => entry.source);
            entrySources.forEach((source, entryIndex) => {
                const entryPath = [...path, "entries", entryIndex, "source"];
                if (!sourceIds.includes(source)) {
                    issue(`Unknown source "${source}"`, entryPath);
                }
                if (entrySources.indexOf(source) !== entryIndex) {
                    issue(`Source "${source}" listed twice`, entryPath);
                }
            });
        });
    });

export type TransparencyDataInput = z.input<typeof TransparencyDataSchema>;
export type TransparencyData = z.output<typeof TransparencyDataSchema>;
export type FundingSource = TransparencyData["funding"]["sources"][number];
export type FundingYear = TransparencyData["funding"]["years"][number];
export type Person = z.output<typeof PersonSchema>;

// What the page shows when the data file does not validate: every value is
// "to be published", never a partly trusted file.
export const EMPTY_TRANSPARENCY_DATA: TransparencyData = {
    organization: {},
    governance: {},
    funding: { currency: "BRL", sources: [], years: [] },
};

export function parseTransparencyData(raw: unknown): TransparencyData {
    const parsed = TransparencyDataSchema.safeParse(raw);
    return parsed.success ? parsed.data : EMPTY_TRANSPARENCY_DATA;
}

export interface FundingRow {
    source: FundingSource;
    amount?: number;
    // Fraction of the year's income, between 0 and 1
    share?: number;
}

export interface FundingYearView {
    year: number;
    accountsUrl?: string;
    rows: FundingRow[];
    total?: number;
}

/**
 * Rows of one year's income table. The total and the shares are computed
 * here and only when every amount of the year is known, so a partly filled
 * year never shows a share of an incomplete total.
 */
export function buildFundingYearView(
    { year, entries, accountsUrl }: FundingYear,
    sources: FundingSource[]
): FundingYearView {
    const complete = entries.every((entry) => entry.amount !== undefined);
    const total = complete
        ? entries.reduce((sum, entry) => sum + (entry.amount ?? 0), 0)
        : undefined;
    const rows = entries.flatMap((entry) => {
        const source = sources.find(({ id }) => id === entry.source);
        if (!source) return [];
        const share =
            total && entry.amount !== undefined
                ? entry.amount / total
                : undefined;
        return [{ source, amount: entry.amount, share }];
    });
    return { year, accountsUrl, rows, total };
}

export function buildFundingViews(data: TransparencyData): FundingYearView[] {
    return [...data.funding.years]
        .sort((a, b) => b.year - a.year)
        .map((year) => buildFundingYearView(year, data.funding.sources));
}

// Sources that no year reports yet: listed with their amount to be published.
export function sourcesWithoutYear(data: TransparencyData): FundingSource[] {
    const reported = new Set(
        data.funding.years.flatMap(({ entries }) =>
            entries.map((entry) => entry.source)
        )
    );
    return data.funding.sources.filter(({ id }) => !reported.has(id));
}
