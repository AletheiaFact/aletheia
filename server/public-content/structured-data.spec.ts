import {
    ClassificationEnum,
    ClassificationKey,
} from "../../lib/classification";
import { toScriptJson } from "../../lib/document-meta";
import type { PublicReview } from "./public-content.types";
import { claimJsonLd, reviewJsonLd } from "./structured-data";

const context = {
    url: "https://example.org/en/claim/a/sentence/b",
    language: "en" as const,
    organization: {
        name: "Checkers",
        url: "https://example.org",
        sameAs: ["https://social.example/checkers"],
    },
};

const review = (changes: Partial<PublicReview> = {}): PublicReview => ({
    id: "1",
    kind: "claim",
    path: "/claim/a/sentence/b",
    dataHash: "b",
    text: "Inflation halved.",
    date: new Date("2026-02-01T00:00:00Z"),
    classification: "misleading",
    claim: {
        id: "2",
        path: "/claim/a",
        title: "Speech",
        contentModel: "Speech",
        date: new Date("2026-01-01T00:00:00Z"),
        personality: { id: "3", name: "Ana", slug: "ana" },
    },
    ...changes,
});

const hasEmptyValue = (value: unknown): boolean =>
    value === null ||
    value === undefined ||
    value === "" ||
    (typeof value === "object" &&
        Object.values(value as object).some(hasEmptyValue));

describe("reviewJsonLd", () => {
    it("describes a check with its own URL, author, verdict and claim", () => {
        expect(reviewJsonLd(review(), context)).toEqual({
            "@context": "https://schema.org",
            "@type": "ClaimReview",
            url: context.url,
            inLanguage: "en",
            datePublished: "2026-02-01T00:00:00.000Z",
            claimReviewed: "Inflation halved.",
            author: {
                "@type": "Organization",
                name: "Checkers",
                url: "https://example.org",
                sameAs: ["https://social.example/checkers"],
            },
            reviewRating: {
                "@type": "Rating",
                ratingValue: 2,
                bestRating: 5,
                worstRating: 1,
                alternateName: "Misleading",
            },
            itemReviewed: {
                "@type": "Claim",
                name: "Speech",
                datePublished: "2026-01-01T00:00:00.000Z",
                author: { "@type": "Person", name: "Ana" },
            },
        });
    });

    it("always has a verdict label, and a number only on the truth scale", () => {
        const rated = Object.keys(ClassificationEnum).filter((key) =>
            Number.isNaN(Number(key))
        ) as ClassificationKey[];
        const numbers = Object.fromEntries(
            rated.map((classification) => {
                const { reviewRating } = reviewJsonLd(
                    review({ classification }),
                    context
                ) as any;
                expect(reviewRating.alternateName).toBeTruthy();
                return [classification, reviewRating.ratingValue];
            })
        );
        expect(numbers).toEqual({
            false: 1,
            misleading: 2,
            exaggerated: 3,
            "trustworthy-but": 4,
            trustworthy: 5,
            "not-fact": undefined,
            unsustainable: undefined,
            unverifiable: undefined,
            arguable: undefined,
        });
    });

    it("words the verdict with the review's methodology", () => {
        const { reviewRating } = reviewJsonLd(
            review({
                classification: "trustworthy",
                classificationMethodology: "rncd-debate",
            }),
            { ...context, language: "pt" }
        ) as any;
        expect(reviewRating).toMatchObject({
            ratingValue: 5,
            alternateName: "Verdadeiro",
        });
    });

    it("leaves out what is unknown instead of sending empty values", () => {
        const base = review();
        const data = reviewJsonLd(
            {
                ...base,
                claim: {
                    ...base.claim!,
                    title: "",
                    date: undefined,
                    personality: null,
                },
            },
            context
        );
        expect(hasEmptyValue(data)).toBe(false);
        expect(data.itemReviewed).toEqual({ "@type": "Claim" });
    });

    it("describes the check of a source as a review of that page", () => {
        const data = reviewJsonLd(
            review({
                kind: "source",
                claim: undefined,
                sourceHref: "https://news.example/1",
            }),
            context
        );
        expect(data).toMatchObject({
            "@type": "Review",
            itemReviewed: {
                "@type": "CreativeWork",
                url: "https://news.example/1",
            },
        });
        expect(data).not.toHaveProperty("claimReviewed");
    });
});

it("names no author for a debate, which has several speakers", () => {
    const { claim } = review();
    expect(
        claimJsonLd({ ...claim!, contentModel: "Debate" }, context)
    ).not.toHaveProperty("author");
});

it("cannot be closed early by a checked sentence", () => {
    const json = toScriptJson({ text: "</script><script>alert(1)" });
    expect(json).not.toContain("<");
    expect(JSON.parse(json).text).toBe("</script><script>alert(1)");
});
