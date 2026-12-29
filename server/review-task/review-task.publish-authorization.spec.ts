import { ForbiddenException } from "@nestjs/common";
import { ReviewTaskService } from "./review-task.service";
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

const build = (
    role: string | Record<string, string>,
    storedReviewerId?: string,
    task: Record<string, unknown> = {}
) => {
    const reports: unknown[] = [];
    const req = {
        user: {
            _id: SELF,
            role: typeof role === "string" ? { main: role } : role,
        },
    };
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
    const service = new ReviewTaskService(
        req as any,
        FakeReviewTaskModel as any,
        effects,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        { isEnableClassificationMethodology: () => false } as any,
        { getById: async () => ({ role: { main: "reviewer" } }) } as any
    );
    const stored = storedReviewerId && {
        _id: "t1",
        reportModel: "Fact-checking",
        machine: {
            value: "submitted",
            context: { reviewData: { reviewerId: storedReviewerId } },
        },
        ...task,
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

    it("uses the name space stored on the task, not the one in the body", async () => {
        const { service } = build({ main: "regular", other: "admin" }, OTHER, {
            nameSpace: "main",
        });
        await expect(
            service.create({ ...publishBody(OTHER), nameSpace: "other" })
        ).rejects.toBeInstanceOf(ForbiddenException);
        expect(saved).toHaveLength(0);
    });

    it("uses the report model stored on the task, not the one in the body", async () => {
        const { service } = build("fact-checker", OTHER);
        await expect(
            service.create({ ...publishBody(OTHER), reportModel: "Request" })
        ).rejects.toBeInstanceOf(ForbiddenException);
        expect(saved).toHaveLength(0);
    });

    it("rejects people who pick themselves as the reviewer", async () => {
        const { service } = build("fact-checker", OTHER);
        const body = publishBody(SELF);
        body.machine.value = "submitted";
        await expect(service.create(body)).rejects.toBeInstanceOf(
            ForbiddenException
        );
        expect(saved).toHaveLength(0);
    });

    it("keeps the state and the people of the task on an auto-saved form", async () => {
        const { service, reports } = build("fact-checker", OTHER);
        await service.autoSaveDraft(HASH, {
            machine: {
                value: "published",
                context: {
                    reviewData: {
                        summary: "text",
                        reviewerId: SELF,
                        usersId: [SELF],
                    },
                    review: {},
                },
            },
        } as any);
        expect(reports).toHaveLength(0);
        expect(saved[0].value).toBe("submitted");
        expect(saved[0].context.reviewData).toEqual({
            summary: "text",
            reviewerId: OTHER,
        });
    });
});

describe("ReviewTaskService access to a task", () => {
    beforeEach(() => (saved.length = 0));

    const stepBody = () => {
        const body = publishBody(OTHER);
        body.machine.value = "submitted";
        return body;
    };
    const context = (reviewData: Record<string, unknown>) => ({
        machine: { value: "assigned", context: { reviewData } },
    });

    it.each(["fact-checker", "reviewer", "admin", "super-admin"])(
        "lets a %s work on a task",
        async (role) => {
            const { service } = build(role, OTHER);
            await service.create(stepBody());
            expect(saved).toHaveLength(1);
        }
    );

    it("rejects a regular user the task is not assigned to", async () => {
        const { service } = build("regular", OTHER);
        const attempts = [
            () => service.create(stepBody()),
            () => service.autoSaveDraft(HASH, stepBody()),
            () => service.addComment(HASH, { comment: "c", text: "t" }),
            () => service.deleteComment(HASH, OTHER),
        ];
        for (const attempt of attempts) {
            await expect(attempt()).rejects.toBeInstanceOf(ForbiddenException);
        }
        expect(saved).toHaveLength(0);
    });

    it("rejects a regular user who starts a task", async () => {
        const { service } = build("regular");
        await expect(service.create(stepBody())).rejects.toBeInstanceOf(
            ForbiddenException
        );
        await expect(
            service.saveDraft(HASH, {
                machine: { context: {} },
                reportModel: "Informative News",
                target: "t1",
            } as any)
        ).rejects.toBeInstanceOf(ForbiddenException);
        expect(saved).toHaveLength(0);
    });

    it("counts only the role in the name space of the task", async () => {
        const { service } = build({ other: "fact-checker" }, OTHER, {
            nameSpace: "main",
        });
        await expect(
            service.create({ ...stepBody(), nameSpace: "other" })
        ).rejects.toBeInstanceOf(ForbiddenException);

        const inOther = build({ other: "fact-checker" }, OTHER, {
            nameSpace: "other",
        });
        await inOther.service.create(stepBody());
        expect(saved).toHaveLength(1);
    });

    it.each([
        ["assignee", { usersId: [SELF] }],
        ["cross-checker", { crossCheckerId: SELF }],
        ["reviewer", { reviewerId: SELF }],
    ])("lets a regular user go on as the %s", async (_name, reviewData) => {
        const { service } = build("regular", OTHER, context(reviewData));
        await service.create(stepBody());
        expect(saved).toHaveLength(1);
    });
});
