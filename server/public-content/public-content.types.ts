import type { ClassificationKey } from "../../lib/classification";

export interface PublicPersonality {
    id: string;
    name: string;
    slug: string;
    description?: string;
}

export interface PublicPage {
    id: string;
    /** Canonical path in the default language: no origin, no locale prefix. */
    path: string;
    updatedAt?: Date;
}

export interface PublicClaim extends PublicPage {
    title: string;
    contentModel: string;
    date?: Date;
    personality: PublicPersonality | null;
    /** Where the claim was made: its public sources. */
    appearances?: string[];
}

export interface PublicReview extends PublicPage {
    kind: "claim" | "source";
    dataHash: string;
    /** The checked sentence, the image claim's title or the source's URL. */
    text: string;
    /** When the review was published. */
    date: Date;
    classification: ClassificationKey;
    classificationMethodology?: string;
    summary?: string;
    claim?: PublicClaim;
    sourceHref?: string;
}

export interface PublicReviewFilter {
    id?: string;
    dataHash?: string;
    /** Id of the claim the review is about. */
    claimId?: string;
    /** Only the newest reviews. */
    limit?: number;
}
