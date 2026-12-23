import { PageMetaService } from "./page-meta.service";

const ORIGIN = "https://example.org";
const HASH = "b".repeat(32);

const review = {
    id: "1",
    kind: "claim",
    path: `/claim/a/sentence/${HASH}`,
    text: "x",
    date: new Date(),
    classification: "false",
    claim: { id: "2", title: "t", path: "/claim/a", contentModel: "Speech" },
};

const build = (content: Record<string, any> = {}) =>
    new PageMetaService(
        {
            getReview: vi.fn(async () => review),
            getClaim: vi.fn(async () => review.claim),
            ...content,
        } as any,
        { get: () => ORIGIN } as any
    );

const request = (language = "pt", namespace?: string) =>
    ({ language, params: namespace ? { namespace } : {} } as any);

const reviewProps = { claim: { _id: "2" }, content: { data_hash: HASH } };

describe("PageMetaService", () => {
    it("points each language at its own URL and at the others", async () => {
        const meta = await build().resolve(
            request("en"),
            "/claim-review",
            reviewProps
        );
        expect(meta).toMatchObject({
            indexable: true,
            canonical: `${ORIGIN}/en${review.path}`,
            locale: "en_US",
            jsonLd: {
                "@type": "ClaimReview",
                url: `${ORIGIN}/en${review.path}`,
            },
        });
        expect(meta!.alternates).toEqual(
            expect.arrayContaining([
                { lang: "pt", url: ORIGIN + review.path },
                { lang: "en", url: `${ORIGIN}/en${review.path}` },
                { lang: "x-default", url: ORIGIN + review.path },
            ])
        );
    });

    it("looks for the review of this claim, not only of this sentence", async () => {
        const getReview = vi.fn(async () => null);
        await build({ getReview }).resolve(
            request(),
            "/claim-review",
            reviewProps
        );
        expect(getReview).toHaveBeenCalledWith({
            dataHash: HASH,
            claimId: "2",
        });
    });

    it.each([
        ["an unreviewed or hidden sentence", "/claim-review", reviewProps],
        [
            "a hidden personality",
            "/personality-page",
            {
                personality: { slug: "a", name: "A", isHidden: true },
            },
        ],
        ["a page nobody opted in", "/login", {}],
    ])("keeps %s out of the index", async (_case, page, props) => {
        const meta = await build({ getReview: async () => null }).resolve(
            request(),
            page,
            props
        );
        expect(meta).toMatchObject({ indexable: false });
        expect(meta).not.toHaveProperty("canonical");
        expect(meta).not.toHaveProperty("jsonLd");
    });

    it("keeps every page of another namespace out of the index", async () => {
        const meta = await build().resolve(
            request("pt", "private"),
            "/claim-review",
            reviewProps
        );
        expect(meta).toMatchObject({ indexable: false });
    });

    it("says nothing, rather than noindex, when the lookup fails", async () => {
        const meta = await build({
            getReview: async () => {
                throw new Error("down");
            },
        }).resolve(request(), "/claim-review", reviewProps);
        expect(meta).toBeNull();
    });
});
