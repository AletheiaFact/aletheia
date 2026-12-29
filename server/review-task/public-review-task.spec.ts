import { toPublicReviewTask, toVisibleReviewTask } from "./public-review-task";
import { ReviewTaskController } from "./review-task.controller";

const task = {
    _id: "t1",
    data_hash: "h1",
    reportModel: "Fact-checking",
    classificationMethodology: "default",
    machine: {
        value: "reported",
        context: {
            reviewData: {
                usersId: ["u1"],
                crossCheckerId: "u2",
                reviewerId: "u3",
                summary: "text",
            },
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

const regular = (_id: string) => ({ _id, role: { main: "regular" } });

describe("toVisibleReviewTask", () => {
    const read = (user: unknown, nameSpace?: string) =>
        toVisibleReviewTask({ ...task, nameSpace }, { user } as any);

    it.each(["u1", "u2", "u3"])("gives participant %s the task", (id) => {
        expect(read(regular(id))._id).toBe("t1");
    });

    it.each(["fact-checker", "reviewer", "admin", "super-admin"])(
        "gives a %s of the name space the task",
        (role) => {
            expect(read({ _id: "u9", role: { main: role } })._id).toBe("t1");
            expect(read({ _id: "u9", role: { a: role } }, "a")._id).toBe("t1");
        }
    );

    it("gives everyone else the public task", () => {
        const factChecker = { _id: "u9", role: { main: "fact-checker" } };
        expect(read(undefined)).toEqual(publicTask);
        expect(read(regular("u9"))).toEqual(publicTask);
        expect(read(factChecker, "a")).toEqual(publicTask);
    });
});

describe("ReviewTaskController reads", () => {
    const service = {
        getReviewTaskByDataHash: vi.fn(),
        getById: vi.fn(),
        getEditorContentObject: vi.fn(),
    };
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

    beforeEach(() => {
        service.getReviewTaskByDataHash.mockResolvedValue(task);
        service.getById.mockResolvedValue(task);
    });

    it("gives a visitor the public task", async () => {
        const { body, setHeader } = await read();
        expect(body).toEqual(publicTask);
        expect(setHeader).not.toHaveBeenCalled();
    });

    it("keeps answers to a session out of shared caches", async () => {
        const assignee = await read(regular("u1"));
        expect(assignee.body).toBe(task);
        expect(assignee.setHeader).toHaveBeenCalledWith(
            "Cache-Control",
            "private, no-cache"
        );

        const { body, setHeader } = await read(regular("u9"));
        expect(body).toEqual(publicTask);
        expect(setHeader).toHaveBeenCalledWith(
            "Cache-Control",
            "private, no-cache"
        );
    });
    it("applies the same rule by id", async () => {
        const byId = (user: unknown) =>
            controller.getById("t1", { user } as any);
        expect(await byId(regular("u1"))).toBe(task);
        expect(await byId(regular("u9"))).toEqual(publicTask);
    });

    it("applies the same rule to the editor content", async () => {
        const query = { reportModel: "Fact-checking", reviewTaskType: "Claim" };
        const editor = async (user: unknown) => {
            await controller.getEditorContentByDataHash("h1", query, {
                user,
            } as any);
            return service.getEditorContentObject.mock.lastCall![0];
        };
        expect(await editor(regular("u1"))).toMatchObject({ summary: "text" });
        expect(await editor(regular("u9"))).toEqual({ usersId: [] });
    });
});
