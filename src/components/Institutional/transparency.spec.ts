import { transparencyData } from "./transparency.data";
import {
    EMPTY_TRANSPARENCY_DATA,
    TransparencyDataInput,
    TransparencyDataSchema,
    buildFundingViews,
    formatLongDate,
    parseTransparencyData,
    pendingFundingRows,
    sourceName,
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

    it("states the governing bodies as what the statute provides", () => {
        const { structure } =
            parseTransparencyData(transparencyData).governance;
        expect(structure?.pt.startsWith("o estatuto prevê dois órgãos: ")).toBe(
            true
        );
        expect(
            structure?.en.startsWith("the statute provides for two bodies: ")
        ).toBe(true);
        // Pay is stated as what the statute forbids, with its article
        expect(
            structure?.pt.endsWith(
                "; o estatuto proíbe qualquer remuneração aos seus integrantes (Art. 10, I)"
            )
        ).toBe(true);
        expect(
            structure?.en.endsWith(
                "; the statute forbids any pay to its members (Art. 10, I)"
            )
        ).toBe(true);
        expect(structure?.pt).not.toContain("não remunerada");
        expect(structure?.en).not.toContain("unpaid");
    });

    it("accepts a filled file", () => {
        expect(issuesOf(filled)).toEqual([]);
    });

    it("accepts a source named in both languages", () => {
        expect(
            issuesOf(
                withFunding({
                    sources: [
                        {
                            id: "campaign",
                            kind: "other",
                            name: { pt: "Campanha", en: "Campaign" },
                        },
                    ],
                    years: [],
                })
            )
        ).toEqual([]);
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

    it("a source named in only one language", () => {
        const issues = issuesOf(
            withFunding({
                sources: [
                    {
                        id: "campaign",
                        kind: "other",
                        name: { pt: "Campanha" },
                    },
                ],
                years: [],
            } as any)
        );
        expect(issues.map((issue) => issue.path.join("."))).toEqual([
            "funding.sources.0.name",
        ]);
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

describe("income still to be published", () => {
    const pendingYear = { year: 2026, entries: [{ source: "grant-y" }] };
    const data = parseTransparencyData(
        withFunding({ years: [...filled.funding.years, pendingYear] })
    );
    const rowsOf = (value: typeof data) =>
        pendingFundingRows(value).map(({ source, year }) => [source.id, year]);

    it("gives no table of its own to a year with no figure", () => {
        expect(buildFundingViews(data).map(({ year }) => year)).toEqual([
            2025, 2024,
        ]);
    });

    it("lists that year's entries with the year", () => {
        expect(rowsOf(data)).toEqual([["grant-y", 2026]]);
    });

    it("lists the sources no year reports first, without a year, then the years, most recent first", () => {
        const years = [
            { year: 2025, entries: [{ source: "grant-x" }] },
            {
                year: 2026,
                entries: [{ source: "donations" }, { source: "grant-x" }],
            },
        ];
        expect(rowsOf(parseTransparencyData(withFunding({ years })))).toEqual([
            ["grant-y", undefined],
            ["donations", 2026],
            ["grant-x", 2026],
            ["grant-x", 2025],
        ]);
    });

    it("keeps the table of a year that has its accounts or one amount", () => {
        const years = [
            {
                year: 2026,
                accountsUrl: "https://example.org/2026.pdf",
                entries: [{ source: "grant-y" }],
            },
            {
                year: 2025,
                entries: [
                    { source: "donations", amount: 0 },
                    { source: "grant-x" },
                ],
            },
        ];
        const partly = parseTransparencyData(withFunding({ years }));
        expect(buildFundingViews(partly).map(({ year }) => year)).toEqual([
            2026, 2025,
        ]);
        expect(rowsOf(partly)).toEqual([]);
    });

    it("has nothing to list when the file is empty", () => {
        expect(pendingFundingRows(EMPTY_TRANSPARENCY_DATA)).toEqual([]);
    });
});

describe("sourceName", () => {
    const [donations, grantX] = parseTransparencyData(filled).funding.sources;

    it("returns the same name in both languages when it is a plain string", () => {
        expect([sourceName(grantX, "pt"), sourceName(grantX, "en")]).toEqual([
            "Foundation X",
            "Foundation X",
        ]);
    });

    it("returns the name of the page's language", () => {
        const source = {
            id: "campaign",
            kind: "other" as const,
            name: { pt: "Campanha", en: "Campaign" },
        };
        expect([sourceName(source, "pt"), sourceName(source, "en")]).toEqual([
            "Campanha",
            "Campaign",
        ]);
    });

    it("returns nothing for a category, which is shown by its kind", () => {
        expect(sourceName(donations, "pt")).toBeUndefined();
    });
});

describe("formatLongDate", () => {
    it("writes the date in full in each language, without shifting the day", () => {
        expect(formatLongDate("2022-01-20", "pt")).toBe(
            "20 de janeiro de 2022"
        );
        expect(formatLongDate("2022-01-20", "en")).toBe("20 January 2022");
        expect(formatLongDate("2022-01-01", "en")).toBe("1 January 2022");
    });
});
