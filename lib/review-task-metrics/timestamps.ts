/**
 * INST-3 (#2493): the canonical timestamps of a review task.
 *
 * - `claimSubmittedAt`: when the claim (or source, or verification request)
 *   under review entered the platform.
 * - `internalPublishedAt`: when the task first reached the workflow state
 *   `published`. This is the workflow's own "published".
 * - `publishedAt`: when the public claim review was created. A task links
 *   to its claim reviews by `data_hash` (the `reviews` virtual of the
 *   ReviewTask schema). When a `data_hash` has several public reviews (a
 *   publish repeated, or a review deleted and published again) the FIRST one
 *   is the publication, unless the caller asks for the latest.
 */
import { objectIdTimeMs, toEpochMs, toIdString } from "./normalize";
import type { StateHistoryEntry } from "./timeline";
import type { ClaimReviewInput, ReviewTaskInput, TargetInput } from "./types";

export type PublishedAtPolicy = "first" | "latest";

export type ClaimSubmittedAtSource = "target.createdAt" | "target._id";

export interface CanonicalTimestamps {
    claimSubmittedAtMs: number | null;
    claimSubmittedAtSource: ClaimSubmittedAtSource | null;
    internalPublishedAtMs: number | null;
    /** Times the task entered `published`; more than 1 is a republication. */
    internalPublishedCount: number;
    publishedAtMs: number | null;
    publishedAtPolicy: PublishedAtPolicy;
    /** The public claim review `publishedAt` was read from. */
    claimReviewId: string | null;
    /** Claim reviews with the task's `data_hash`, public or not. */
    claimReviewCount: number;
    publicClaimReviewCount: number;
    /** Earliest linked claim review of any status, for "has a claim review". */
    anyClaimReviewAtMs: number | null;
    /** null when the target row was not supplied. */
    targetDeleted: boolean | null;
}

export interface CanonicalTimestampsInput {
    task: ReviewTaskInput;
    stateHistory: StateHistoryEntry[];
    /** Claim reviews whose `data_hash` is the task's. */
    claimReviews: ClaimReviewInput[];
    target?: TargetInput | null;
    asOfMs?: number;
    publishedAtPolicy?: PublishedAtPolicy;
}

const claimReviewTimeMs = (review: ClaimReviewInput) =>
    toEpochMs(review.date) ??
    toEpochMs(review.createdAt) ??
    objectIdTimeMs(toIdString(review._id));

/**
 * Public as the site shows it at the time of the export: published, not
 * soft-deleted, not hidden. Hidden and deleted are current flags, not dated
 * events, so a cut-off cannot see a review that was public then and is not
 * now.
 */
export const isPublicClaimReview = (review: ClaimReviewInput) =>
    review.isPublished !== false &&
    review.isDeleted !== true &&
    review.isHidden !== true;

function readClaimSubmittedAt(
    task: ReviewTaskInput,
    target: TargetInput | null | undefined
): Pick<CanonicalTimestamps, "claimSubmittedAtMs" | "claimSubmittedAtSource"> {
    const createdAt = toEpochMs(target?.createdAt);
    if (createdAt !== null) {
        return {
            claimSubmittedAtMs: createdAt,
            claimSubmittedAtSource: "target.createdAt",
        };
    }
    // The target's ObjectId is generated when it is created, so its
    // timestamp is the creation second even without the target row. A
    // target's own `date` is not used: on a claim revision it is the day the
    // statement was made, not the day it reached the platform.
    const fromId = objectIdTimeMs(toIdString(task.target));
    return {
        claimSubmittedAtMs: fromId,
        claimSubmittedAtSource: fromId === null ? null : "target._id",
    };
}

export function canonicalTimestamps(
    input: CanonicalTimestampsInput
): CanonicalTimestamps {
    const { task, stateHistory, target, asOfMs } = input;
    const publishedAtPolicy = input.publishedAtPolicy ?? "first";

    const publications = stateHistory.filter(
        (entry) => entry.to === "published"
    );

    const dated = input.claimReviews
        .map((review) => ({
            id: toIdString(review._id),
            atMs: claimReviewTimeMs(review),
            isPublic: isPublicClaimReview(review),
        }))
        .filter(
            (
                review
            ): review is {
                id: string | null;
                atMs: number;
                isPublic: boolean;
            } =>
                review.atMs !== null &&
                (asOfMs === undefined || review.atMs <= asOfMs)
        )
        .sort(
            (a, b) => a.atMs - b.atMs || (a.id ?? "").localeCompare(b.id ?? "")
        );
    const publicReviews = dated.filter((review) => review.isPublic);
    const chosen =
        publishedAtPolicy === "first"
            ? publicReviews[0]
            : publicReviews[publicReviews.length - 1];

    return {
        ...readClaimSubmittedAt(task, target),
        internalPublishedAtMs: publications[0]?.atMs ?? null,
        internalPublishedCount: publications.length,
        publishedAtMs: chosen?.atMs ?? null,
        publishedAtPolicy,
        claimReviewId: chosen?.id ?? null,
        claimReviewCount: dated.length,
        publicClaimReviewCount: publicReviews.length,
        anyClaimReviewAtMs: dated[0]?.atMs ?? null,
        targetDeleted:
            target === null || target === undefined
                ? null
                : target.isDeleted === true,
    };
}
