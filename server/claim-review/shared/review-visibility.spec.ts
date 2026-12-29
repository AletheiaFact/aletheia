import { toVisibleContent, toVisibleReview } from "./review-visibility";

const as = (role?: Record<string, string>): any =>
    role ? { user: { _id: "u", role } } : {};
const review = (extra = {}) => ({
    _id: "r",
    data_hash: "h",
    isHidden: true,
    isPublished: true,
    nameSpace: "main",
    usersId: ["u1"],
    report: { summary: "text", classification: "false" },
    ...extra,
});

describe("toVisibleReview", () => {
    it.each([undefined, { main: "regular" }, { other: "admin" }])(
        "sends a hidden review without its content to %o",
        (role) => {
            const visible = toVisibleReview(review(), as(role));
            expect(visible).toMatchObject({ _id: "r", isHidden: true });
            expect(visible.report).toBeUndefined();
            expect(visible.usersId).toBeUndefined();
        }
    );

    it.each(["fact-checker", "reviewer", "admin", "super-admin"])(
        "sends a hidden review whole to a %s",
        (role) => {
            const stored = review();
            expect(toVisibleReview(stored, as({ main: role }))).toBe(stored);
        }
    );

    it("sends other reviews whole and passes a missing one through", () => {
        const stored = review({ isHidden: false });
        expect(toVisibleReview(stored, as())).toBe(stored);
        expect(toVisibleReview(null, as())).toBeNull();
    });
});

describe("toVisibleContent", () => {
    const content = () => ({
        content: "text",
        props: { id: 1, classification: "false" },
    });
    const without = { content: "text", props: { id: 1 } };

    it("keeps the classification of a review the caller may see", async () => {
        const stored = content();
        expect(
            await toVisibleContent(stored, as(), async () =>
                review({ isHidden: false })
            )
        ).toBe(stored);
        expect(
            await toVisibleContent(stored, as({ main: "admin" }), async () =>
                review()
            )
        ).toBe(stored);
    });

    it("drops it when the review is hidden or gone", async () => {
        expect(
            await toVisibleContent(content(), as(), async () => review())
        ).toEqual(without);
        expect(
            await toVisibleContent(content(), as(), async () => null)
        ).toEqual(without);
    });

    it("does not look for a review of content without a classification", async () => {
        const getReview = vi.fn();
        await toVisibleContent({ props: { id: 1 } }, as(), getReview);
        expect(getReview).not.toHaveBeenCalled();
    });
});
