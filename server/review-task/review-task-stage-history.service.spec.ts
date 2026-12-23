import { Logger } from "@nestjs/common";
import { Types } from "mongoose";
import {
    completeFlowRows,
    row,
    task,
} from "../../lib/review-task-metrics/fixtures/history-shapes";
import {
    deriveStageHistory,
    STAGE_HISTORY_ROW_PROJECTION,
} from "../../lib/review-task-metrics";
import { ReviewTaskEffectsService } from "./review-task-effects.service";
import { MongoReviewTaskStageHistoryService } from "./mongo/review-task-stage-history.service";
import { MongoReviewTaskService } from "./mongo/review-task.service";

const TASK = task();

function build(storedTask: unknown = TASK, rows: unknown[] = []) {
    const reviewTaskModel = {
        findById: vi.fn(() => ({ lean: async () => storedTask })),
        collection: { updateOne: vi.fn(async () => ({})) },
    };
    const historyModel = { find: vi.fn(() => ({ lean: async () => rows })) };
    const service = new MongoReviewTaskStageHistoryService(
        reviewTaskModel as any,
        historyModel as any
    );
    return { service, reviewTaskModel, historyModel };
}

describe("ReviewTaskStageHistoryService.refresh", () => {
    it("reads the task's creation time and its rows of either target model, projected", async () => {
        const { service, reviewTaskModel, historyModel } = build();

        await service.refresh(TASK._id as string);

        // An ObjectId even when called with a string: the History schema
        // does not cast `targetId`
        const taskId = new Types.ObjectId(TASK._id as string);
        expect(reviewTaskModel.findById).toHaveBeenCalledWith(taskId, {
            createdAt: 1,
        });
        expect(historyModel.find).toHaveBeenCalledWith(
            {
                targetId: taskId,
                targetModel: { $in: ["ReviewTask", "ClaimReviewTask"] },
            },
            STAGE_HISTORY_ROW_PROJECTION
        );
    });

    it("stores what deriveStageHistory gives, unless a longer history is stored", async () => {
        const rows = completeFlowRows();
        const { service, reviewTaskModel } = build(TASK, rows);
        const { stageHistory } = deriveStageHistory(TASK, rows);

        await service.refresh(TASK._id as string);

        const [filter, update] =
            reviewTaskModel.collection.updateOne.mock.calls[0];
        expect(filter).toEqual({
            _id: TASK._id,
            "stateHistory.7": { $exists: false },
        });
        expect(update.$set.stageDurations).toEqual(
            stageHistory!.stageDurations
        );
        expect(
            update.$set.stateHistory.map((entry: any) => ({
                ...entry,
                byUserId: entry.byUserId.toHexString(),
                historyId: entry.historyId.toHexString(),
            }))
        ).toEqual(stageHistory!.stateHistory);
        expect(update.$set.stateHistory[0].byUserId).toBeInstanceOf(
            Types.ObjectId
        );
    });

    it("writes nothing while the task has no row, or when the task is gone", async () => {
        const noRows = build(TASK, []);
        const noTask = build(null, completeFlowRows());

        await noRows.service.refresh(TASK._id as string);
        await noTask.service.refresh(TASK._id as string);

        expect(
            noRows.reviewTaskModel.collection.updateOne
        ).not.toHaveBeenCalled();
        expect(
            noTask.reviewTaskModel.collection.updateOne
        ).not.toHaveBeenCalled();
    });

    it("warns about a row it cannot read, and stores the others", async () => {
        const warn = vi
            .spyOn(Logger.prototype, "warn")
            .mockImplementation(() => undefined);
        const { service, reviewTaskModel } = build(TASK, [
            ...completeFlowRows(),
            row({
                at: "2024-03-06T10:00:00Z",
                type: "published",
                before: "published",
                after: "a-state-added-later",
            }),
        ]);

        await service.refresh(TASK._id as string);

        expect(warn).toHaveBeenCalledWith(
            expect.stringContaining("after-state-unknown")
        );
        expect(
            reviewTaskModel.collection.updateOne.mock.calls[0][1].$set
                .stateHistory
        ).toHaveLength(7);
        warn.mockRestore();
    });

    it("never throws: the transition that called it stands", async () => {
        const error = vi
            .spyOn(Logger.prototype, "error")
            .mockImplementation(() => undefined);
        const { service, reviewTaskModel } = build(TASK, completeFlowRows());
        reviewTaskModel.collection.updateOne.mockRejectedValue(
            new Error("connection lost")
        );

        await expect(
            service.refresh(TASK._id as string)
        ).resolves.toBeUndefined();
        expect(error).toHaveBeenCalledWith(
            expect.stringContaining("connection lost")
        );
        error.mockRestore();
    });
});

describe("the stage history follows the history row", () => {
    const reviewTask = {
        _id: TASK._id,
        machine: {
            value: "reported",
            context: { reviewData: {}, review: {} },
        },
    };

    it("recordHistory refreshes the task once its row is written", async () => {
        const calls: string[] = [];
        const effects = new ReviewTaskEffectsService(
            { user: { _id: "u1" } } as any,
            {} as any,
            {} as any,
            {
                getHistoryParams: () => ({}),
                createHistory: async () => calls.push("row"),
            } as any,
            {} as any,
            {
                refresh: async (id: string) => calls.push(`refresh ${id}`),
            } as any
        );

        await effects.recordHistory(reviewTask);

        expect(calls).toEqual(["row", `refresh ${TASK._id}`]);
    });

    it("a new task's history is recorded after the task is stored", async () => {
        let stored!: () => void;
        class FakeReviewTaskModel {
            save = () =>
                new Promise<void>((resolve) => {
                    stored = resolve;
                });
            constructor(body: Record<string, unknown>) {
                Object.assign(this, body);
            }
        }
        const effects = {
            recordHistory: vi.fn(async () => undefined),
            recordStateEvent: vi.fn(),
        };
        const service = new MongoReviewTaskService(
            { user: { _id: "u1", role: { main: "admin" } } } as any,
            FakeReviewTaskModel as any,
            effects as any,
            {} as any,
            {} as any,
            {} as any,
            {} as any,
            { isEnableClassificationMethodology: () => false } as any
        );
        vi.spyOn(service, "getReviewTaskByDataHash").mockResolvedValue(
            null as any
        );

        const created = await service.create({
            ...reviewTask,
            data_hash: "a".repeat(32),
            reportModel: "Fact-checking",
            reviewTaskType: "Claim",
            nameSpace: "main",
            target: "t1",
            recaptcha: "",
        } as any);
        expect(effects.recordHistory).not.toHaveBeenCalled();

        stored();
        await vi.waitFor(() =>
            expect(effects.recordHistory).toHaveBeenCalledWith(created)
        );
    });
});
