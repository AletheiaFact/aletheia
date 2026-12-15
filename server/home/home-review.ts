// Fields of a personality that the home review card renders
// (ReviewCard -> PersonalityMinimalCard -> PersonalityCardAvatar and the
// sentence link). Everything else (wikidata, wikipedia, image, twitter...) is
// dead weight serialized into the page props and the Next query.
const HOME_REVIEW_PERSONALITY_FIELDS = [
    "_id",
    "isHidden",
    "name",
    "slug",
    "description",
    "avatar",
] as const;

const slimPersonality = (personality: any): any => {
    if (Array.isArray(personality)) {
        return personality.map(slimPersonality);
    }
    if (!personality) {
        return personality;
    }
    return Object.fromEntries(
        HOME_REVIEW_PERSONALITY_FIELDS.filter(
            (field) => personality[field] !== undefined
        ).map((field) => [field, personality[field]])
    );
};

export const slimHomeReview = <T extends { personality?: any }>(review: T): T => ({
    ...review,
    personality: slimPersonality(review.personality),
});
