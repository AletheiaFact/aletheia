import { readFileSync } from "fs";
import { join } from "path";
import { ClassificationEnum } from "../../../lib/classification";
import {
    INSTITUTIONAL_PAGES,
    INSTITUTIONAL_PAGE_IDS,
} from "../../../lib/institutional-pages";
import {
    DONATION_PAGE,
    InstitutionalPagePropsSchema,
    contentKeys,
    institutionalContent,
    splitPending,
} from "./institutionalContent";
import { FUNDING_SOURCE_KINDS } from "./transparency.schema";

const LANGUAGES = ["pt", "en"] as const;

const locale = (language: string, namespace: string) =>
    JSON.parse(
        readFileSync(
            join(
                process.cwd(),
                "public/locales",
                language,
                `${namespace}.json`
            ),
            "utf8"
        )
    );

const lookup = (bundle: unknown, key: string): unknown =>
    key
        .split(".")
        .reduce(
            (value, part) => (value as Record<string, unknown>)?.[part],
            bundle
        );

const pages = INSTITUTIONAL_PAGE_IDS.map(
    (page) => [page, institutionalContent[page]] as const
);

const classifications = Object.keys(ClassificationEnum).filter((key) =>
    Number.isNaN(Number(key))
);
// [namespace, key] of the strings the widgets read, which no block names
const WIDGET_KEYS: [string, string][] = [
    ["common", "toBePublished"],
    ["common", "contactEmail"],
    ["footer", "sections.institutional.links.methodology"],
    ["footer", "sections.institutional.links.corrections"],
    ["footer", "sections.institutional.links.funding"],
    ...classifications.map((key): [string, string] => [
        "methodology",
        `definitions.${key}`,
    ]),
    ...FUNDING_SOURCE_KINDS.map((kind): [string, string] => [
        "fundingTransparency",
        `kinds.${kind}`,
    ]),
    ...[
        "legalName",
        "legalForm",
        "taxId",
        "founded",
        "structure",
        "board",
        "editorialControl",
        "editorialTeam",
        "income",
        "incomeByYear",
        "year",
        "source",
        "amount",
        "share",
        "total",
        "accounts",
    ].map((label): [string, string] => [
        "fundingTransparency",
        `labels.${label}`,
    ]),
];

const flatKeys = (bundle: object, prefix = ""): string[] =>
    Object.entries(bundle).flatMap(([key, value]) =>
        typeof value === "string"
            ? [`${prefix}${key}`]
            : flatKeys(value, `${prefix}${key}.`)
    );

// Who supplies a pending item, as the markers name them in each language
const SUPPLIERS: Record<string, string> = {
    "da diretoria": "the board",
    "da equipe de produto": "the product team",
    "da equipe editorial": "the editorial team",
    "da tesouraria": "the treasurer",
    "da diretoria e da equipe de produto": "the board and the product team",
};

const source = (file: string) =>
    readFileSync(
        join(process.cwd(), "src/components/Institutional", file),
        "utf8"
    );

const pendingOf = (text: string) =>
    splitPending(text).flatMap((segment) =>
        segment.type === "pending" ? [segment] : []
    );

describe("institutional pages", () => {
    it("has content for every page the view controller serves", () => {
        expect(Object.keys(institutionalContent).sort()).toEqual(
            Object.keys(INSTITUTIONAL_PAGES).sort()
        );
    });

    describe.each(pages)("%s", (_page, content) => {
        const bundles = LANGUAGES.map(
            (language) =>
                [language, locale(language, content.namespace)] as const
        );

        it.each(bundles)("has every string it reads in %s", (_lang, bundle) => {
            const missing = contentKeys(content).filter((key) => {
                const value = lookup(bundle, key);
                return typeof value !== "string" || !value.trim();
            });
            expect(missing).toEqual([]);
        });

        it.each(bundles)(
            "shows every string of its namespace in %s",
            (_lang, bundle) => {
                const read = new Set([
                    ...contentKeys(content),
                    ...WIDGET_KEYS.flatMap(([namespace, key]) =>
                        namespace === content.namespace ? [key] : []
                    ),
                ]);
                expect(
                    flatKeys(bundle).filter((key) => !read.has(key))
                ).toEqual([]);
            }
        );

        it.each(bundles)(
            "has one <n> tag per configured link in %s",
            (_lang, bundle) => {
                for (const { blocks } of content.sections) {
                    for (const block of blocks) {
                        if (block.type !== "paragraph") continue;
                        const text = lookup(bundle, block.key) as string;
                        const tags = [...text.matchAll(/<(\d+)>/g)].map(
                            ([, index]) => Number(index)
                        );
                        expect([block.key, tags]).toEqual([
                            block.key,
                            (block.links ?? []).map((_href, index) => index),
                        ]);
                    }
                }
            }
        );

        it("leaves the same items to be published in both languages", () => {
            const [pt, en] = bundles.map(([, bundle]) =>
                contentKeys(content).map((key) =>
                    pendingOf(lookup(bundle, key) as string).map(
                        ({ from }) => from
                    )
                )
            );
            // Every marker names who must supply the text, and the same
            // supplier in both languages
            expect(en.flat().every(Boolean)).toBe(true);
            expect(
                pt.map((suppliers) =>
                    suppliers.map((supplier) => SUPPLIERS[supplier as string])
                )
            ).toEqual(en);
        });

        it.each(bundles)(
            "never prints who supplies a pending item in %s",
            (_lang, bundle) => {
                const shown = contentKeys(content).flatMap((key) =>
                    pendingOf(lookup(bundle, key) as string).map(
                        ({ what }) => what
                    )
                );
                const suppliers = [
                    ...Object.keys(SUPPLIERS),
                    ...Object.values(SUPPLIERS).map((name) => `from ${name}`),
                ];
                expect(
                    shown.filter((what) =>
                        suppliers.some((supplier) => what.endsWith(supplier))
                    )
                ).toEqual([]);
            }
        );

        it("keeps markers out of the SEO strings and the linked text", () => {
            for (const [, bundle] of bundles) {
                const linked = content.sections.flatMap(({ blocks }) =>
                    blocks.flatMap((block) =>
                        block.type === "paragraph" && block.links
                            ? [block.key]
                            : []
                    )
                );
                for (const key of ["title", "lead", ...linked]) {
                    expect(pendingOf(lookup(bundle, key) as string)).toEqual(
                        []
                    );
                }
            }
        });
    });

    it.each(LANGUAGES)("has the strings of the widgets in %s", (language) => {
        const missing = WIDGET_KEYS.filter(
            ([namespace, key]) =>
                typeof lookup(locale(language, namespace), key) !== "string"
        );
        expect(missing).toEqual([]);
    });
});

describe("corrections page", () => {
    it.each([
        [
            "pt",
            "Como as correções funcionam hoje",
            "Correções",
            "ainda não adotou uma política de correções",
            "A política ainda não foi adotada, e a composição do comitê não está publicada.",
        ],
        [
            "en",
            "How corrections work today",
            "Corrections",
            "has not yet adopted a corrections policy",
            "The policy has not been adopted yet, and the composition of the committee is not published.",
        ],
    ])(
        "describes current behaviour and says no policy is adopted in %s",
        (language, title, footerLabel, notAdopted, notPublished) => {
            const page = locale(language, "correctionsPolicy");
            expect(page.title).toBe(title);
            expect(page.lead).toContain(notAdopted);
            expect(page.commitment.codeOfConduct).toContain(notPublished);
            // The footer link and the methodology link do not call it a policy
            expect(
                lookup(
                    locale(language, "footer"),
                    "sections.institutional.links.corrections"
                )
            ).toBe(footerLabel);
            expect(locale(language, "methodology").corrections.link).toContain(
                `<0>${title.charAt(0).toLowerCase()}${title.slice(1)}</0>`
            );
        }
    );
});

describe("corrections request", () => {
    it("shows the plain contact address, with no request button", () => {
        const [request] = institutionalContent["corrections-policy"].sections;
        expect(request.id).toBe("request");
        expect(
            request.blocks.flatMap((block) =>
                block.type === "widget" ? [block.widget] : []
            )
        ).toEqual(["contactEmail"]);
        expect(source("ContactEmail.tsx")).not.toMatch(/Button|subject/);
        for (const language of LANGUAGES) {
            const bundle = locale(language, "correctionsPolicy");
            expect(lookup(bundle, "request.button")).toBeUndefined();
            expect(lookup(bundle, "request.subject")).toBeUndefined();
        }
    });

    it("asks who reads the address before it asks for the deadlines", () => {
        const keys = contentKeys(institutionalContent["corrections-policy"]);
        expect(keys.indexOf("request.readerPending")).toBeGreaterThan(-1);
        expect(keys.indexOf("request.readerPending")).toBe(
            keys.indexOf("request.deadlinePending") - 1
        );
    });

    it.each([
        ["pt", "o aviso não é exibido para administradores."],
        ["en", "the notice is not shown to administrators."],
    ])(
        "says the hidden notice is not shown to administrators in %s",
        (language, text) => {
            expect(locale(language, "correctionsPolicy").today.hide).toContain(
                text
            );
        }
    );
});

describe("methodology page", () => {
    it("no longer shows the triage and messaging-assistant paragraphs", () => {
        const keys = contentKeys(institutionalContent.methodology);
        expect(keys).not.toContain("selection.triage");
        expect(keys).not.toContain("sendClaim.assistant");
        for (const language of LANGUAGES) {
            const bundle = locale(language, "methodology");
            expect(lookup(bundle, "selection.triage")).toBeUndefined();
            expect(lookup(bundle, "sendClaim.assistant")).toBeUndefined();
        }
    });

    it.each([
        [
            "pt",
            "O <0>Código de Conduta</0> prevê que",
            "O endereço de contato do site é:",
            "O Código diz que as evidências ditam as conclusões",
        ],
        [
            "en",
            "The <0>Code of Conduct</0> provides that",
            "The site's contact address is:",
            "The Code says that the evidence dictates the conclusions",
        ],
    ])(
        "states the Code of Conduct's commitments as the Code's, and gives the contact address without a promise, in %s",
        (language, provides, address, codeSays) => {
            const bundle = locale(language, "methodology");
            expect(bundle.research.reply.startsWith(provides)).toBe(true);
            expect(bundle.sendClaim.email).toBe(address);
            expect(bundle.nonPartisanship.commitment).toContain(codeSays);
        }
    );

    it("lists where the platform differs from the Manual between the review and the ratings", () => {
        const { sections } = institutionalContent.methodology;
        const ids = sections.map(({ id }) => id);
        expect(
            ids.slice(ids.indexOf("review"), ids.indexOf("ratings") + 1)
        ).toEqual(["review", "differences", "ratings"]);
        const keys = contentKeys(institutionalContent.methodology);
        expect(keys).toEqual(
            expect.arrayContaining([
                "differences.intro",
                "differences.crossCheck",
                "differences.record",
                "differences.requests",
            ])
        );
        expect(keys).not.toContain("review.crossCheckChoice");
        for (const language of LANGUAGES) {
            expect(
                lookup(
                    locale(language, "methodology"),
                    "review.crossCheckChoice"
                )
            ).toBeUndefined();
        }
    });

    it.each(LANGUAGES)(
        "gives no percentage and no count of requests in %s",
        (language) => {
            const bundle = locale(language, "methodology");
            const { channels } = bundle.selection;
            // Link tags (<0>…</0>) are not figures
            const requests = bundle.sendClaim.requests.replace(/<\/?\d+>/g, "");
            expect(channels).not.toContain("%");
            expect(requests).not.toMatch(/[\d%]/);
            // The only figures of the paragraph are those of its three dates
            expect(channels.match(/\d+/g)).toEqual([
                "23",
                "2026",
                "25",
                "2025",
                "4",
                "2025",
            ]);
        }
    );

    it("asks which AI features run in production in both languages", () => {
        expect(contentKeys(institutionalContent.methodology)).toContain(
            "ai.productionPending"
        );
    });
});

describe("funding page", () => {
    it("has no row that links the legal-register file", () => {
        const widgets = readFileSync(
            join(
                process.cwd(),
                "src/components/Institutional/TransparencyWidgets.tsx"
            ),
            "utf8"
        );
        expect(widgets).not.toMatch(/statute/i);
        for (const language of LANGUAGES) {
            expect(
                lookup(
                    locale(language, "fundingTransparency"),
                    "labels.statute"
                )
            ).toBeUndefined();
        }
    });

    it("has no registered-address row and still shows the CNPJ", () => {
        const widgets = source("TransparencyWidgets.tsx");
        expect(widgets).not.toMatch(/adress|address/i);
        expect(widgets).toContain("footer:legalRegistration");
        for (const language of LANGUAGES) {
            const bundle = locale(language, "fundingTransparency");
            expect(lookup(bundle, "labels.address")).toBeUndefined();
            expect(typeof lookup(bundle, "labels.taxId")).toBe("string");
        }
    });

    it("has no donate button and no PIX card, only a link to the donation page", () => {
        for (const file of [
            "TransparencyWidgets.tsx",
            "InstitutionalPage.tsx",
        ]) {
            expect(source(file)).not.toMatch(/Donat|AletheiaButton/);
        }
        const donate = institutionalContent[
            "funding-transparency"
        ].sections.find(({ id }) => id === "donate");
        expect(donate?.blocks).toEqual([
            { type: "paragraph", key: "donate.how", links: [DONATION_PAGE] },
            { type: "paragraph", key: "donate.holderPending" },
        ]);
        for (const language of LANGUAGES) {
            expect(lookup(locale(language, "home"), "donateUrlButton")).toBe(
                DONATION_PAGE
            );
        }
    });

    it("lists partnerships by pointing to the About page, after the independence section", () => {
        const { sections } = institutionalContent["funding-transparency"];
        const ids = sections.map(({ id }) => id);
        expect(ids.indexOf("partnerships")).toBe(
            ids.indexOf("independence") + 1
        );
        expect(sections[ids.indexOf("partnerships")].blocks).toEqual([
            { type: "paragraph", key: "partnerships.list", links: ["/about"] },
            { type: "paragraph", key: "partnerships.pending" },
        ]);
        expect(
            contentKeys(institutionalContent["funding-transparency"])
        ).not.toContain("independence.logos");
        for (const language of LANGUAGES) {
            expect(
                lookup(
                    locale(language, "fundingTransparency"),
                    "independence.logos"
                )
            ).toBeUndefined();
        }
    });

    it.each([
        [
            "pt",
            "nenhuma foi publicada para nenhum exercício",
            "fontes de financiamento ainda não estão publicadas",
        ],
        [
            "en",
            "none has been published for any year",
            "Our funding sources are not published yet",
        ],
    ])("says no accounts are published in %s", (language, table, sources) => {
        const bundle = locale(language, "fundingTransparency");
        expect(bundle.funding.table).toContain(table);
        expect(bundle.independence.verdicts).toContain(sources);
    });
});

describe("InstitutionalPagePropsSchema", () => {
    it.each(INSTITUTIONAL_PAGE_IDS)("accepts %s", (page) => {
        expect(
            InstitutionalPagePropsSchema.safeParse({ page, lang: "pt" }).data
        ).toEqual({ page });
    });

    it("rejects a page that does not exist", () => {
        expect(
            InstitutionalPagePropsSchema.safeParse({ page: "about" }).success
        ).toBe(false);
        expect(InstitutionalPagePropsSchema.safeParse({}).success).toBe(false);
    });
});

describe("splitPending", () => {
    it("returns plain text unchanged", () => {
        expect(splitPending("Plain text.")).toEqual([
            { type: "text", text: "Plain text." },
        ]);
    });

    it("splits a marker into what is missing and who supplies it", () => {
        expect(
            splitPending(
                "Before. [[NEEDS: the deadline, in days, from the board]] After."
            )
        ).toEqual([
            { type: "text", text: "Before. " },
            {
                type: "pending",
                what: "the deadline, in days",
                from: "the board",
            },
            { type: "text", text: " After." },
        ]);
    });

    it("accepts a marker without a supplier and several markers", () => {
        expect(splitPending("[[NEEDS: a]][[NEEDS: b, from c]]")).toEqual([
            { type: "pending", what: "a" },
            { type: "pending", what: "b", from: "c" },
        ]);
    });

    it.each(Object.entries(SUPPLIERS))(
        "strips the Portuguese supplier %s and the English one",
        (pt, en) => {
            expect(
                splitPending(`[[NEEDS: os prazos de resposta, ${pt}]]`)
            ).toEqual([
                { type: "pending", what: "os prazos de resposta", from: pt },
            ]);
            expect(
                splitPending(`[[NEEDS: the deadlines, from ${en}]]`)
            ).toEqual([{ type: "pending", what: "the deadlines", from: en }]);
        }
    );

    it("takes the supplier only from the clause after the last comma", () => {
        expect(
            splitPending(
                "[[NEEDS: a receita de cada exercício desde 2022, da campanha e das doações, com os valores, da tesouraria]]"
            )
        ).toEqual([
            {
                type: "pending",
                what: "a receita de cada exercício desde 2022, da campanha e das doações, com os valores",
                from: "da tesouraria",
            },
        ]);
        expect(
            splitPending(
                "[[NEEDS: the income from donations, from 2022 on, by source, from the treasurer]]"
            )
        ).toEqual([
            {
                type: "pending",
                what: "the income from donations, from 2022 on, by source",
                from: "the treasurer",
            },
        ]);
    });

    it("keeps a marker whole when its last clause names no supplier", () => {
        for (const text of [
            "o prazo de resposta da diretoria, em dias",
            "a decisão da diretoria",
            "the answer from the board, in days",
            "words from the board",
            "a lista, desde 2022",
            "o prazo, data a definir",
        ]) {
            expect(splitPending(`[[NEEDS: ${text}]]`)).toEqual([
                { type: "pending", what: text },
            ]);
        }
    });
});
