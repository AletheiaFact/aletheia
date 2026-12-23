import type { ClassificationKey } from "../../lib/classification";
import { getClassificationLabel } from "../../lib/classification-methodology";
import type { SiteLocale } from "../../lib/locales";
import type { SiteOrganization } from "../../src/utils/siteFeatures";
import { ContentModelEnum } from "../types/enums";
import type {
    PublicClaim,
    PublicPersonality,
    PublicReview,
} from "./public-content.types";

/**
 * schema.org descriptions of the public pages.
 * ClaimReview: https://developers.google.com/search/docs/appearance/structured-data/factcheck
 */

/**
 * Where a verdict sits between false (1) and true (5). Google reads
 * `ratingValue` as closeness to the truth, so a verdict that does not make
 * that statement ("not a fact", "unverifiable") has no number and is
 * described by its label only. This is an editorial scale: change it with
 * the fact-checking team.
 */
export const TRUTH_SCALE: Partial<Record<ClassificationKey, number>> = {
    false: 1,
    misleading: 2,
    exaggerated: 3,
    "trustworthy-but": 4,
    trustworthy: 5,
};

export interface StructuredDataContext {
    /** Absolute URL of the page the data is on. */
    url: string;
    language: SiteLocale;
    organization: SiteOrganization;
}

type JsonLd = Record<string, unknown>;

/** Drops the properties without a value; schema.org has no use for null. */
const compact = (value: JsonLd): JsonLd =>
    Object.fromEntries(
        Object.entries(value).filter(
            ([, item]) => item !== undefined && item !== null && item !== ""
        )
    );

const isoDate = (date?: Date | string): string | undefined => {
    const parsed = date ? new Date(date) : null;
    return parsed && !Number.isNaN(parsed.getTime())
        ? parsed.toISOString()
        : undefined;
};

const person = (personality?: PublicPersonality | null) =>
    personality
        ? compact({
              "@type": "Person",
              name: personality.name,
              description: personality.description,
          })
        : undefined;

const publisher = (organization: SiteOrganization) => ({
    "@type": "Organization",
    name: organization.name ?? new URL(organization.url).hostname,
    url: organization.url,
    ...(organization.sameAs.length && { sameAs: organization.sameAs }),
});

function rating(review: PublicReview, language: SiteLocale) {
    const value = TRUTH_SCALE[review.classification];
    return compact({
        "@type": "Rating",
        ...(value && { ratingValue: value, bestRating: 5, worstRating: 1 }),
        alternateName: getClassificationLabel(
            review.classificationMethodology,
            review.classification,
            language
        ),
    });
}

/** "Verdict: summary", the text under a search result or a shared link. */
export function reviewDescription(
    review: PublicReview,
    language: SiteLocale
): string {
    const label = getClassificationLabel(
        review.classificationMethodology,
        review.classification,
        language
    );
    // Summaries come from the report editor and can hold markup.
    const summary = (review.summary ?? "")
        .replace(/<[^>]*>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    return summary ? `${label}: ${summary}` : `${label}: ${review.text}`;
}

export function reviewJsonLd(
    review: PublicReview,
    { url, language, organization }: StructuredDataContext
): JsonLd {
    const base = {
        "@context": "https://schema.org",
        url,
        inLanguage: language,
        datePublished: isoDate(review.date),
        author: publisher(organization),
        reviewRating: rating(review, language),
    };

    if (!review.claim) {
        // A check of a whole page is a review of that page, not of a claim.
        return compact({
            ...base,
            "@type": "Review",
            itemReviewed: { "@type": "CreativeWork", url: review.sourceHref },
        });
    }

    const { claim } = review;
    return compact({
        ...base,
        "@type": "ClaimReview",
        claimReviewed: review.text,
        itemReviewed: compact({
            "@type": "Claim",
            name: claim.title,
            datePublished: isoDate(claim.date),
            author: person(claim.personality),
            appearance: claim.appearances?.length
                ? claim.appearances.map((href) => ({
                      "@type": "CreativeWork",
                      url: href,
                  }))
                : undefined,
        }),
    });
}

export function claimJsonLd(
    claim: PublicClaim,
    { url, language }: Pick<StructuredDataContext, "url" | "language">
): JsonLd {
    return compact({
        "@context": "https://schema.org",
        "@type": "Claim",
        url,
        inLanguage: language,
        name: claim.title,
        datePublished: isoDate(claim.date),
        // A debate has several speakers, so no single author.
        author:
            claim.contentModel === ContentModelEnum.Debate
                ? undefined
                : person(claim.personality),
    });
}

export function personJsonLd(
    personality: {
        name: string;
        description?: string;
        image?: string;
        wikidata?: string;
    },
    { url }: Pick<StructuredDataContext, "url">
): JsonLd {
    return compact({
        "@context": "https://schema.org",
        "@type": "Person",
        url,
        name: personality.name,
        description: personality.description,
        image: personality.image,
        sameAs: personality.wikidata
            ? `https://www.wikidata.org/wiki/${personality.wikidata}`
            : undefined,
    });
}
