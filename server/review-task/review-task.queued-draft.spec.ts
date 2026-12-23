import { toStored } from "../mcp/review-workflow/review-log";
import { buildClaimContext } from "../mcp/review-workflow/machine";
import { ReviewTaskService } from "./review-task.service";

const USER_ID = "62585756d665dc7bf4b14aa3";
const HASH = "a".repeat(32);

const draft = {
    ...toStored({
        summary: "O número não confere.",
        questions: ["Qual é o dado oficial?"],
        report: "O dado oficial é 100.",
        verification: "Consultamos a base.",
        sources: [
            {
                href: "https://example.org/base",
                field: "report",
                quotedText: "dado oficial é 100",
            },
        ],
    }),
    classification: "false",
};

const queuedTask = (extra: Record<string, unknown> = {}) => {
    const context = buildClaimContext([], "c1");
    const task = {
        _id: "t1",
        reportModel: "Fact-checking",
        nameSpace: "main",
        origin: "automated_monitoring",
        machine: {
            value: "unassigned" as unknown,
            context: {
                ...context,
                reviewData: { ...context.reviewData, ...draft },
            } as any,
        },
        ...extra,
    };
    return { ...task, toObject: () => task };
};

const build = (task: any, user: any = { _id: USER_ID, role: {} }) => {
    const model = { findByIdAndUpdate: vi.fn(async () => ({})) };
    const service = new ReviewTaskService(
        { user } as any,
        model as any,
        { recordHistory: vi.fn(), recordStateEvent: vi.fn() } as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        { isEnableClassificationMethodology: () => true } as any
    );
    const found: any = Promise.resolve(task);
    found.populate = () => found;
    vi.spyOn(service, "getReviewTaskByDataHash").mockReturnValue(found);
    const saved = () =>
        (model.findByIdAndUpdate.mock.calls as any)[0][1].$set.machine;
    return { service, saved };
};

/** What the web form posts when a checker assigns a queued task. */
const assignBody = (extra: Record<string, unknown> = {}) =>
    ({
        data_hash: HASH,
        reportModel: "Fact-checking",
        reviewTaskType: "Claim",
        nameSpace: "main",
        target: "c1",
        machine: {
            value: { assigned: "undraft" },
            context: {
                ...buildClaimContext([], "c1"),
                reviewData: {
                    ...buildClaimContext([], "c1").reviewData,
                    usersId: [USER_ID],
                },
            },
        },
        ...extra,
    } as any);

describe("assigning a queued task from the web form", () => {
    it("keeps the draft the form did not send", async () => {
        const { service, saved } = build(queuedTask());
        await service.create(assignBody());
        const { reviewData } = saved().context;
        expect(reviewData).toMatchObject(draft);
        expect(reviewData.usersId.map(String)).toEqual([USER_ID]);
        expect(reviewData.reviewerId).toBeNull();
        expect(reviewData.crossCheckerId).toBeNull();
    });

    it("prefers what the form sent", async () => {
        const { service, saved } = build(queuedTask());
        const body = assignBody();
        body.machine.context.reviewData.summary = "Outro resumo";
        await service.create(body);
        expect(saved().context.reviewData.summary).toBe("Outro resumo");
        expect(saved().context.reviewData.report).toBe(draft.report);
    });

    it("drops a suggested label the chosen methodology does not offer", async () => {
        const task = queuedTask();
        task.machine.context.reviewData.classification = "misleading";
        const { service, saved } = build(task);
        await service.create(
            assignBody({ classificationMethodology: "rncd-debate" })
        );
        expect(saved().context.reviewData.classification).toBe("");
        expect(saved().context.reviewData.report).toBe(draft.report);
    });

    it("lets a checker clear a field once the task is theirs", async () => {
        const task = queuedTask();
        task.machine.value = { assigned: "draft" };
        const { service, saved } = build(task);
        await service.create(assignBody());
        expect(saved().context.reviewData.summary).toBe("");
        expect(saved().context.reviewData.sources).toEqual([]);
    });
});

describe("the task given to public pages", () => {
    const read = (task: any, user?: any) =>
        build(task, user ?? null).service.getReviewTaskByDataHashWithUsernames(
            HASH
        ) as Promise<any>;

    it("hides a pipeline's draft from visitors", async () => {
        const task = await read(queuedTask());
        expect(JSON.stringify(task)).not.toMatch(
            /não confere|dado oficial|example\.org|"false"/
        );
        expect(task.machine.value).toBe("unassigned");
    });

    it("shows it to people who are logged in", async () => {
        const task = await read(queuedTask(), { _id: USER_ID });
        expect(task.machine.context.reviewData).toMatchObject(draft);
    });

    it("shows it once published", async () => {
        const task = queuedTask();
        task.machine.value = "published";
        expect((await read(task)).machine.context.reviewData).toMatchObject(
            draft
        );
    });

    it("leaves tasks put in the queue by people as they were", async () => {
        const task = await read(queuedTask({ origin: undefined }));
        expect(task.machine.context.reviewData).toMatchObject(draft);
    });
});
