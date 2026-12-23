import { completeFlowRows, oid, task } from "./fixtures/history-shapes";
import { reconstructTimeline } from "./timeline";
import { canonicalTimestamps } from "./timestamps";

const ms = (iso: string) => Date.parse(iso);
const review = (
    at: string,
    n: number,
    extra: Record<string, unknown> = {}
) => ({
    _id: oid(at, n),
    data_hash: "0123456789abcdef0123456789abcdef",
    date: at,
    isPublished: true,
    isHidden: false,
    isDeleted: false,
    ...extra,
});
const history = () =>
    reconstructTimeline(task(), completeFlowRows()).stateHistory;

describe("canonicalTimestamps (INST-3, #2493)", () => {
    it("keeps the internal `published` step and the public review apart", () => {
        const result = canonicalTimestamps({
            task: task(),
            stateHistory: history(),
            claimReviews: [review("2024-03-05T14:00:02Z", 1)],
            target: { _id: task().target, createdAt: "2024-02-28T09:00:00Z" },
        });

        expect(result).toMatchObject({
            claimSubmittedAtMs: ms("2024-02-28T09:00:00Z"),
            claimSubmittedAtSource: "target.createdAt",
            internalPublishedAtMs: ms("2024-03-05T14:00:00Z"),
            internalPublishedCount: 1,
            publishedAtMs: ms("2024-03-05T14:00:02Z"),
            claimReviewId: oid("2024-03-05T14:00:02Z", 1),
            claimReviewCount: 1,
            publicClaimReviewCount: 1,
            targetDeleted: false,
        });
    });

    it("a task whose internal step has no public review has no publishedAt", () => {
        const result = canonicalTimestamps({
            task: task(),
            stateHistory: history(),
            claimReviews: [],
        });

        expect(result.internalPublishedAtMs).not.toBeNull();
        expect(result.publishedAtMs).toBeNull();
        expect(result.claimReviewId).toBeNull();
        expect(result.targetDeleted).toBeNull();
    });

    it("republished: the first public review by default, the latest on request", () => {
        const claimReviews = [
            review("2024-06-01T10:00:00Z", 2),
            review("2024-03-05T14:00:02Z", 1),
        ];
        const first = canonicalTimestamps({
            task: task(),
            stateHistory: history(),
            claimReviews,
        });
        const latest = canonicalTimestamps({
            task: task(),
            stateHistory: history(),
            claimReviews,
            publishedAtPolicy: "latest",
        });

        expect(first).toMatchObject({
            publishedAtPolicy: "first",
            publishedAtMs: ms("2024-03-05T14:00:02Z"),
            claimReviewId: oid("2024-03-05T14:00:02Z", 1),
            publicClaimReviewCount: 2,
        });
        expect(latest).toMatchObject({
            publishedAtPolicy: "latest",
            publishedAtMs: ms("2024-06-01T10:00:00Z"),
            claimReviewId: oid("2024-06-01T10:00:00Z", 2),
        });
    });

    it("hidden, deleted and unpublished reviews are counted but are not the publication", () => {
        const result = canonicalTimestamps({
            task: task(),
            stateHistory: history(),
            claimReviews: [
                review("2024-03-05T14:00:02Z", 1, { isHidden: true }),
                review("2024-03-06T10:00:00Z", 2, { isDeleted: true }),
                review("2024-03-07T10:00:00Z", 3, { isPublished: false }),
                review("2024-03-08T10:00:00Z", 4),
            ],
        });

        expect(result).toMatchObject({
            claimReviewCount: 4,
            publicClaimReviewCount: 1,
            publishedAtMs: ms("2024-03-08T10:00:00Z"),
            anyClaimReviewAtMs: ms("2024-03-05T14:00:02Z"),
        });
    });

    it("a review created after the cut-off does not exist yet", () => {
        const result = canonicalTimestamps({
            task: task(),
            stateHistory: history(),
            claimReviews: [review("2024-03-05T14:00:02Z", 1)],
            asOfMs: ms("2024-03-05T14:00:01Z"),
        });

        expect(result).toMatchObject({
            publishedAtMs: null,
            claimReviewCount: 0,
        });
    });

    it("dates a review by `date`, then createdAt, then its id; drops one with none", () => {
        const at = "2024-03-05T14:00:02Z";
        const dateless = (extra: Record<string, unknown>) => ({
            ...review(at, 1),
            date: undefined,
            ...extra,
        });

        for (const claimReview of [
            dateless({ createdAt: { $date: at } }),
            dateless({}),
        ]) {
            expect(
                canonicalTimestamps({
                    task: task(),
                    stateHistory: [],
                    claimReviews: [claimReview],
                }).publishedAtMs
            ).toBe(ms(at));
        }
        expect(
            canonicalTimestamps({
                task: task(),
                stateHistory: [],
                claimReviews: [dateless({ _id: "x" })],
            })
        ).toMatchObject({ publishedAtMs: null, claimReviewCount: 0 });
    });

    it("claimSubmittedAt falls back to the target id's timestamp, never to the statement's date", () => {
        const base = { task: task(), stateHistory: [], claimReviews: [] };
        const withStatementDate = {
            _id: task().target,
            date: "2019-01-01T00:00:00Z",
        };

        expect(
            canonicalTimestamps({ ...base, target: withStatementDate })
        ).toMatchObject({
            claimSubmittedAtMs: ms("2024-02-28T09:00:00Z"),
            claimSubmittedAtSource: "target._id",
        });
        expect(canonicalTimestamps(base)).toMatchObject({
            claimSubmittedAtMs: ms("2024-02-28T09:00:00Z"),
            claimSubmittedAtSource: "target._id",
        });
        expect(
            canonicalTimestamps({ ...base, task: task({ target: undefined }) })
        ).toMatchObject({
            claimSubmittedAtMs: null,
            claimSubmittedAtSource: null,
        });
    });

    it("reports a soft-deleted target and leaves the timestamps alone", () => {
        const result = canonicalTimestamps({
            task: task(),
            stateHistory: history(),
            claimReviews: [review("2024-03-05T14:00:02Z", 1)],
            target: { _id: task().target, isDeleted: true },
        });

        expect(result.targetDeleted).toBe(true);
        expect(result.publishedAtMs).toBe(ms("2024-03-05T14:00:02Z"));
    });

    it("a second internal publication is counted; the first one is the timestamp", () => {
        const stateHistory = [
            ...history(),
            ...history()
                .filter((entry) => entry.to === "published")
                .map((entry) => ({ ...entry, atMs: entry.atMs + 1000 })),
        ];

        expect(
            canonicalTimestamps({
                task: task(),
                stateHistory,
                claimReviews: [],
            })
        ).toMatchObject({
            internalPublishedAtMs: ms("2024-03-05T14:00:00Z"),
            internalPublishedCount: 2,
        });
    });
});
