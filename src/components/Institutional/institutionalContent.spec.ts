import { readFileSync } from "fs";
import { join } from "path";
import { ClassificationEnum } from "../../../lib/classification";
import {
    INSTITUTIONAL_PAGES,
    INSTITUTIONAL_PAGE_IDS,
} from "../../../lib/institutional-pages";
import {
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
            join(process.cwd(), "public/locales", language, `${namespace}.json`),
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
    ["correctionsPolicy", "request.button"],
    ["correctionsPolicy", "request.subject"],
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
        "address",
        "founded",
        "statute",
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
            (language) => [language, locale(language, content.namespace)] as const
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
            expect(pt).toEqual(en);
            // Every marker names who must supply the text
            expect(pt.flat().every(Boolean)).toBe(true);
        });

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
});
