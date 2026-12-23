import { toPublicReviewTask } from "./public-review-task";
import { ReviewTaskController } from "./review-task.controller";

const task = {
    _id: "t1",
    data_hash: "h1",
    reportModel: "Fact-checking",
    classificationMethodology: "default",
    machine: {
        value: "reported",
        context: {
            reviewData: { usersId: ["u1"], summary: "text" },
            review: { isPartialReview: true },
        },
    },
    target: "c1",
};
const publicTask = {
    reportModel: "Fact-checking",
    classificationMethodology: "default",
    machine: {
        value: "reported",
        context: {
            isPublicView: true,
            reviewData: { usersId: [] },
            review: {},
        },
    },
};

describe("toPublicReviewTask", () => {
    it("keeps the state, the model and the methodology", () => {
        expect(toPublicReviewTask(task)).toEqual(publicTask);
    });

    it("passes on a missing task", () => {
        expect(toPublicReviewTask(null)).toBeNull();
    });
});

describe("ReviewTaskController.getByDataHash", () => {
    const service = { getReviewTaskByDataHash: vi.fn() };
    const controller = new ReviewTaskController(
        service as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any
    );
    const read = async (user?: unknown) => {
        const setHeader = vi.fn();
        const body = await controller.getByDataHash(
            "h1",
            { user } as any,
            { setHeader } as any
        );
        return { body, setHeader };
    };

    beforeEach(() => service.getReviewTaskByDataHash.mockResolvedValue(task));

    it("gives a visitor the public task", async () => {
        const { body, setHeader } = await read();
        expect(body).toEqual(publicTask);
        expect(setHeader).not.toHaveBeenCalled();
    });

    it("gives a logged-in user the task and keeps it out of shared caches", async () => {
        const { body, setHeader } = await read({ _id: "u1" });
        expect(body).toBe(task);
        expect(setHeader).toHaveBeenCalledWith(
            "Cache-Control",
            "private, no-cache"
        );
    });
});
