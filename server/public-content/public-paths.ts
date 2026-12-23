import { ContentModelEnum } from "../types/enums";

/**
 * The one place that knows the public URL of each kind of content. Paths are
 * in the default language and have no origin.
 */

interface ClaimPathInput {
    id: string;
    slug: string;
    contentModel: string;
    personalitySlug?: string;
}

const segment = encodeURIComponent;

export const personalityPath = (slug: string) =>
    `/personality/${segment(slug)}`;

export const eventPath = (slug: string) => `/event/${segment(slug)}`;

export const sourcePath = (dataHash: string) => `/source/${segment(dataHash)}`;

export function claimPath({
    id,
    slug,
    contentModel,
    personalitySlug,
}: ClaimPathInput): string {
    if (contentModel === ContentModelEnum.Debate) {
        return `/claim/${id}/debate`;
    }
    return personalitySlug
        ? `${personalityPath(personalitySlug)}/claim/${segment(slug)}`
        : `/claim/${segment(slug)}`;
}

export function claimReviewPath(
    claim: ClaimPathInput,
    dataHash: string
): string {
    const isImage = claim.contentModel === ContentModelEnum.Image;
    const contentPath = `/${isImage ? "image" : "sentence"}/${segment(
        dataHash
    )}`;

    if (claim.personalitySlug) {
        return `${personalityPath(claim.personalitySlug)}/claim/${segment(
            claim.slug
        )}${contentPath}`;
    }
    // The route for images without a personality takes the id, not the slug.
    return `/claim/${isImage ? claim.id : segment(claim.slug)}${contentPath}`;
}
