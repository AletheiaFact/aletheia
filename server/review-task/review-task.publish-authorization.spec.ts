import { ForbiddenException } from "@nestjs/common";
import { MongoReviewTaskService } from "./mongo/review-task.service";
import { ReviewTaskEffectsService } from "./review-task-effects.service";

const SELF = "5f0000000000000000000001";
const OTHER = "5f0000000000000000000002";
const HASH = "a".repeat(32);

const saved: any[] = [];
class FakeReviewTaskModel {
    static findByIdAndUpdate = vi.fn(async (_id: unknown, upd: any) => {
        saved.push(upd.$set.machine);
        return {};
    });
    save = async () => saved.push((this as any).machine);
    constructor(body: Record<string, unknown>) {
        Object.assign(this, body);
    }
}

const build = (role: string, storedReviewerId?: string) => {
    const reports: unknown[] = [];
    const req = { user: { _id: SELF, role: { main: role } } };
    const effects = new ReviewTaskEffectsService(
        req as any,
        { create: async () => ({}) } as any,
        { create: async (r: unknown) => (reports.push(r), r) } as any,
        {} as any,
        {} as any,
        {} as any
    );
    vi.spyOn(effects, "recordHistory").mockResolvedValue(undefined);
    vi.spyOn(effects, "recordStateEvent").mockReturnValue(undefined);
    const service = new MongoReviewTaskService(
        req as any,
        FakeReviewTaskModel as any,
        effects,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        { isEnableClassificationMethodology: () => false } as any
    );
    const stored = storedReviewerId && {
        _id: "t1",
        reportModel: "Fact-checking",
        machine: {
            value: "submitted",
            context: { reviewData: { reviewerId: storedReviewerId } },
        },
        toObject() {
            return { ...this };
        },
    };
    vi.spyOn(service, "getReviewTaskByDataHash").mockResolvedValue(
        (stored || null) as any
    );
    return { service, reports };
};

// The reviewerId in the body is client-controlled: it must never grant publishing
const publishBody = (reviewerId: string) =>
    ({
        data_hash: HASH,
        reportModel: "Fact-checking",
        reviewTaskType: "Claim",
        nameSpace: "main",
        target: "t1",
        recaptcha: "x",
        machine: {
            value: "published",
            context: { reviewData: { reviewerId }, review: {} },
        },
    } as any);

describe("ReviewTaskService publish authorization", () => {
    beforeEach(() => (saved.length = 0));

    it("rejects a non-reviewer who puts their own id in the body", async () => {
        const { service, reports } = build("regular", OTHER);
        await expect(service.create(publishBody(SELF))).rejects.toBeInstanceOf(
            ForbiddenException
        );
        await new Promise((r) => setImmediate(r));
        expect(reports).toHaveLength(0);
        expect(saved).toHaveLength(0);
    });

    it("rejects a non-admin creating a task that starts as published", async () => {
        const { service } = build("fact-checker");
        await expect(service.create(publishBody(SELF))).rejects.toBeInstanceOf(
            ForbiddenException
        );
        expect(saved).toHaveLength(0);
    });

    it("lets the reviewer stored on the task publish", async () => {
        const { service, reports } = build("reviewer", SELF);
        await service.create(publishBody(OTHER));
        await new Promise((r) => setImmediate(r));
        expect(reports).toHaveLength(1);
    });

    it("lets an admin publish", async () => {
        const { service, reports } = build("admin", OTHER);
        await service.create(publishBody(OTHER));
        await new Promise((r) => setImmediate(r));
        expect(reports).toHaveLength(1);
    });
});
