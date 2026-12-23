import { transparencyData } from "./transparency.data";
import {
    EMPTY_TRANSPARENCY_DATA,
    TransparencyDataInput,
    TransparencyDataSchema,
    buildFundingViews,
    parseTransparencyData,
    sourcesWithoutYear,
} from "./transparency.schema";

const filled: TransparencyDataInput = {
    organization: {
        legalName: "Example Association",
        legalForm: { pt: "Associação", en: "Association" },
        foundedOn: "2020-01-31",
    },
    governance: {
        board: [{ name: "A. Person", role: { pt: "Presidente", en: "Chair" } }],
        editorialControl: { pt: "Texto", en: "Text" },
        editorialTeam: [
            {
                name: "B. Person",
                role: { pt: "Editora", en: "Editor" },
                bio: { pt: "Jornalista", en: "Journalist" },
            },
        ],
    },
    funding: {
        currency: "BRL",
        sources: [
            { id: "donations", kind: "donations" },
            {
                id: "grant-x",
                kind: "foundation-grant",
                name: "Foundation X",
                url: "https://example.org/",
            },
            { id: "grant-y", kind: "foundation-grant", name: "Foundation Y" },
        ],
        years: [
            {
                year: 2024,
                entries: [
                    { source: "donations", amount: 250 },
                    { source: "grant-x", amount: 750 },
                ],
            },
            {
                year: 2025,
                entries: [
                    { source: "donations", amount: 100 },
                    { source: "grant-x" },
                ],
            },
        ],
    },
};

const issuesOf = (data: unknown) => {
    const parsed = TransparencyDataSchema.safeParse(data);
    return parsed.success ? [] : parsed.error.issues;
};

const withFunding = (
    funding: Partial<TransparencyDataInput["funding"]>
): TransparencyDataInput => ({
    ...filled,
    funding: { ...filled.funding, ...funding },
});

describe("transparency data file", () => {
    it("ships a file that passes the schema", () => {
        expect(issuesOf(transparencyData)).toEqual([]);
    });

    it("accepts a filled file", () => {
        expect(issuesOf(filled)).toEqual([]);
    });
});

describe("TransparencyDataSchema rejects", () => {
    it("a negative amount", () => {
        const issues = issuesOf(
            withFunding({
                years: [
                    {
                        year: 2024,
                        entries: [{ source: "donations", amount: -1 }],
                    },
                ],
            })
        );
        expect(issues.map((issue) => issue.path.join("."))).toEqual([
            "funding.years.0.entries.0.amount",
        ]);
    });

    it("an amount typed as text", () => {
        expect(
            issuesOf(
                withFunding({
                    years: [
                        {
                            year: 2024,
                            entries: [
                                { source: "donations", amount: "R$ 250" },
                            ],
                        },
                    ],
                } as any)
            )
        ).toHaveLength(1);
    });

    it("an entry for a source that is not declared", () => {
        const issues = issuesOf(
            withFunding({
                years: [{ year: 2024, entries: [{ source: "unknown" }] }],
            })
        );
        expect(issues.map((issue) => issue.message)).toEqual([
            'Unknown source "unknown"',
        ]);
    });

    it("a source listed twice in a year, which would count it twice", () => {
        const issues = issuesOf(
            withFunding({
                years: [
                    {
                        year: 2024,
                        entries: [
                            { source: "donations", amount: 1 },
                            { source: "donations", amount: 2 },
                        ],
                    },
                ],
            })
        );
        expect(issues.map((issue) => issue.message)).toEqual([
            'Source "donations" listed twice',
        ]);
    });

    it("a duplicate year and a duplicate source id", () => {
        const [year] = filled.funding.years;
        expect(
            issuesOf(withFunding({ years: [year, year] })).map(
                (issue) => issue.message
            )
        ).toEqual(["Duplicate year 2024"]);
        expect(
            issuesOf(
                withFunding({
                    sources: [
                        { id: "donations", kind: "donations" },
                        { id: "donations", kind: "other" },
                    ],
                    years: [],
                })
            ).map((issue) => issue.message)
        ).toEqual(['Duplicate source "donations"']);
    });

    it("a currency other than BRL, an unknown key and a malformed date", () => {
        expect(issuesOf(withFunding({ currency: "USD" } as any))).toHaveLength(
            1
        );
        expect(issuesOf({ ...filled, funders: [] })).toHaveLength(1);
        expect(
            issuesOf({
                ...filled,
                organization: { foundedOn: "31/01/2020" },
            })
        ).toHaveLength(1);
    });

    it("a board member without a role in both languages", () => {
        expect(
            issuesOf({
                ...filled,
                governance: {
                    board: [{ name: "A. Person", role: { pt: "Presidente" } }],
                },
            })
        ).toHaveLength(1);
    });
});

describe("parseTransparencyData", () => {
    it("returns the parsed file", () => {
        expect(parseTransparencyData(filled).funding.years).toHaveLength(2);
    });

    it("publishes nothing from a file that does not validate", () => {
        expect(
            parseTransparencyData(
                withFunding({
                    years: [{ year: 2024, entries: [{ source: "unknown" }] }],
                })
            )
        ).toBe(EMPTY_TRANSPARENCY_DATA);
    });
});

describe("funding views", () => {
    const [latest, previous] = buildFundingViews(parseTransparencyData(filled));

    it("lists the most recent year first", () => {
        expect([latest.year, previous.year]).toEqual([2025, 2024]);
    });

    it("computes the total and each share from the amounts", () => {
        expect(previous.total).toBe(1000);
        expect(
            previous.rows.map(({ source, amount, share }) => [
                source.id,
                amount,
                share,
            ])
        ).toEqual([
            ["donations", 250, 0.25],
            ["grant-x", 750, 0.75],
        ]);
    });

    it("shows no total and no share for a year with a missing amount", () => {
        expect(latest.total).toBeUndefined();
        expect(latest.rows.map(({ amount, share }) => [amount, share])).toEqual(
            [
                [100, undefined],
                [undefined, undefined],
            ]
        );
    });

    it("shows no share when the year's income is zero", () => {
        const [view] = buildFundingViews(
            parseTransparencyData(
                withFunding({
                    years: [
                        {
                            year: 2024,
                            entries: [{ source: "donations", amount: 0 }],
                        },
                    ],
                })
            )
        );
        expect(view.total).toBe(0);
        expect(view.rows[0].share).toBeUndefined();
    });

    it("lists the sources that no year reports yet", () => {
        expect(
            sourcesWithoutYear(parseTransparencyData(filled)).map(
                ({ id }) => id
            )
        ).toEqual(["grant-y"]);
    });
});
