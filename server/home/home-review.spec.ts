import { slimHomeReview } from "./home-review";

const personality = {
    _id: "6adc35c2e91ab00d7c8e1d3b",
    isHidden: false,
    wikidata: "Q37181",
    description: "35.º e 39.º presidente do Brasil",
    slug: "luiz-inacio-lula-da-silva",
    name: "Luiz Inácio Lula da Silva",
    isDeleted: false,
    deletedAt: null,
    createdAt: "2026-10-24T04:36:18.281Z",
    updatedAt: "2026-10-24T04:36:18.281Z",
    __v: 0,
    isAllowedProp: true,
    image: "https://example.org/500px.jpg",
    wikipedia: "https://pt.wikipedia.org/wiki/Lula",
    avatar: "https://example.org/120px.jpg",
    twitterAccounts: ["LulaOficial"],
};

const review = {
    content: { content: "texto", data_hash: "abc" },
    personality,
    reviewHref: "/personality/x/claim/y/sentence/abc",
    claim: { contentModel: "Speech", slug: "y", title: "t" },
    report: {},
};

describe("slimHomeReview", () => {
    it("keeps only the personality fields the review card renders", () => {
        const { personality: slim } = slimHomeReview(review);
        expect(slim).toEqual({
            _id: personality._id,
            isHidden: false,
            description: personality.description,
            slug: personality.slug,
            name: personality.name,
            avatar: personality.avatar,
        });
    });

    it("leaves every other review field untouched", () => {
        const { personality: _p, ...rest } = slimHomeReview(review);
        const { personality: _q, ...expected } = review;
        expect(rest).toEqual(expected);
    });

    it("does not mutate the input review", () => {
        const copy = JSON.parse(JSON.stringify(review));
        slimHomeReview(review);
        expect(review).toEqual(copy);
    });

    it("keeps reviews without a personality (unattributed claims)", () => {
        const noPerson = { ...review, personality: undefined };
        expect(slimHomeReview(noPerson).personality).toBeUndefined();
    });

    it("slims a personality returned as a one-item array", () => {
        const { personality: slim } = slimHomeReview({
            ...review,
            personality: [personality],
        });
        expect(slim).toEqual([expect.objectContaining({ slug: personality.slug })]);
        expect(Object.keys(slim[0])).not.toContain("wikipedia");
    });

    it("shrinks the serialized review", () => {
        expect(JSON.stringify(slimHomeReview(review)).length).toBeLessThan(
            JSON.stringify(review).length * 0.75
        );
    });
});
