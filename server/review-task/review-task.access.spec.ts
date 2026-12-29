import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { ReviewTaskService } from "./review-task.service";

const SELF = "5f0000000000000000000001";
const PERSON = "5f0000000000000000000002";
const TASK = "5f0000000000000000000003";
const OWN_COMMENT = "5f0000000000000000000004";
const OTHER_COMMENT = "5f0000000000000000000005";

const build = ({
    user = { _id: SELF, role: { main: "fact-checker" } } as unknown,
    storedReviewData = {} as Record<string, unknown>,
    personRole = "reviewer" as string | null,
} = {}) => {
    const pipelines: any[] = [];
    const saved: any[] = [];
    const model = {
        aggregate: (pipeline: any[]) => {
            pipelines.push(pipeline);
            return { exec: async () => [] };
        },
        findByIdAndUpdate: async (_id: unknown, update: any) => {
            saved.push(update.$set.machine.context.reviewData);
            return {};
        },
    };
    const commentService = {
        keepCommentsOf: vi.fn(async (_target, _linked, comments: any[]) =>
            comments.filter(({ _id }) => _id === OWN_COMMENT)
        ),
        updateManyComments: vi.fn(async () => undefined),
    };
    const usersService = {
        getById: vi.fn(async () => {
            if (!personRole) throw new Error("User not found");
            return { role: { main: personRole } };
        }),
    };
    const service = new ReviewTaskService(
        { user } as any,
        model as any,
        { recordHistory: async () => {}, recordStateEvent: () => {} } as any,
        {} as any,
        {} as any,
        {} as any,
        commentService as any,
        { isEnableClassificationMethodology: () => false } as any,
        usersService as any
    );
    const task = {
        _id: TASK,
        nameSpace: "main",
        reportModel: "Fact-checking",
        machine: {
            value: "reported",
            context: { reviewData: storedReviewData, review: {} },
        },
        toObject() {
            return { ...this };
        },
    };
    vi.spyOn(service, "getReviewTaskByDataHash").mockResolvedValue(task as any);
    const save = (reviewData: Record<string, unknown>) =>
        service.create({
            data_hash: "h",
            nameSpace: "main",
            machine: {
                value: "reported",
                context: { reviewData: { usersId: [], ...reviewData } },
            },
        } as any);
    return { service, save, saved, pipelines, commentService };
};

describe("ReviewTaskService task lists", () => {
    const list = async (user: unknown, nameSpace = "main") => {
        const { service, pipelines } = build({ user });
        const filterUser = {
            assigned: false,
            crossChecked: false,
            reviewed: false,
        };
        await service.listAll({
            value: "reported",
            filterUser,
            nameSpace,
            reviewTaskType: "Claim",
            page: 0,
            pageSize: 10,
            order: "asc",
        } as any);
        await service.countReviewTasksNotDeleted(
            "reported",
            filterUser,
            nameSpace,
            "Claim" as any
        );
        const [listed, counted] = pipelines.map(([first]) => first.$match);
        expect(counted.$and).toEqual(listed.$and);
        expect(counted._id).toEqual(listed._id);
        return listed;
    };

    it("lists every task for staff of the name space", async () => {
        const match = await list({ _id: SELF, role: { main: "reviewer" } });
        expect(match).not.toHaveProperty("$and");
        expect(match).not.toHaveProperty("_id");
    });

    it.each([
        [{ main: "regular" }, "main"],
        [{ main: "fact-checker" }, "other"],
    ])("lists the tasks %j takes part in in %s", async (role, nameSpace) => {
        const match = await list({ _id: SELF, role }, nameSpace);
        const paths = match.$and[0].$or.flatMap((entry: any) =>
            Object.entries(entry).map(([path, id]) => [path, String(id)])
        );
        expect(paths).toEqual([
            ["machine.context.reviewData.usersId", SELF],
            ["machine.context.reviewData.crossCheckerId", SELF],
            ["machine.context.reviewData.reviewerId", SELF],
        ]);
    });

    it("lists nothing for a client without an account", async () => {
        const match = await list({ isM2M: true, role: { main: "regular" } });
        expect(match._id).toEqual({ $in: [] });
    });
});

describe("ReviewTaskService comments in a save", () => {
    const comments = [{ _id: OWN_COMMENT }, { _id: OTHER_COMMENT }];

    it("keeps and updates the comments of the task", async () => {
        const { save, saved, commentService } = build();
        await save({
            reviewComments: comments,
            crossCheckingComments: comments,
        });
        expect(commentService.updateManyComments).toHaveBeenCalledWith([
            { _id: OWN_COMMENT },
        ]);
        expect(saved[0].reviewComments.map(String)).toEqual([OWN_COMMENT]);
        expect(saved[0].crossCheckingComments.map(String)).toEqual([
            OWN_COMMENT,
        ]);
    });

    it("does the same when the open form is saved", async () => {
        const { service, saved } = build();
        await service.autoSaveDraft("h", {
            machine: { context: { reviewData: { reviewComments: comments } } },
        } as any);
        expect(saved[0].reviewComments.map(String)).toEqual([OWN_COMMENT]);
    });
});

describe("ReviewTaskService chosen people", () => {
    it.each([
        ["crossCheckerId", "fact-checker"],
        ["crossCheckerId", "reviewer"],
        ["reviewerId", "reviewer"],
        ["reviewerId", "admin"],
    ])("accepts as %s a %s", async (field, personRole) => {
        const { save, saved } = build({ personRole });
        await save({ [field]: PERSON });
        expect(String(saved[0][field])).toBe(PERSON);
    });

    it.each([
        ["crossCheckerId", "regular"],
        ["crossCheckerId", null],
        ["reviewerId", "regular"],
        ["reviewerId", "fact-checker"],
    ])("refuses as %s a %s", async (field, personRole) => {
        const { save, saved } = build({ personRole });
        await expect(save({ [field]: PERSON })).rejects.toBeInstanceOf(
            BadRequestException
        );
        expect(saved).toHaveLength(0);
    });

    it("keeps the person the task already has", async () => {
        const { save, saved } = build({
            personRole: "regular",
            storedReviewData: { reviewerId: PERSON },
        });
        await save({ reviewerId: PERSON });
        expect(String(saved[0].reviewerId)).toBe(PERSON);
    });
});

describe("ReviewTaskService edit access", () => {
    const ask = async (role: Record<string, string>, stored = true) => {
        const { service } = build({ user: { _id: SELF, role } });
        if (!stored) {
            vi.spyOn(service, "getReviewTaskByDataHash").mockResolvedValue(
                null as any
            );
        }
        return service.assertEditAccess("h");
    };

    it("is for the staff of the task's name space", async () => {
        await expect(ask({ main: "fact-checker" })).resolves.toBeUndefined();
        for (const role of [{ main: "regular" }, { other: "admin" }]) {
            await expect(ask(role)).rejects.toBeInstanceOf(ForbiddenException);
        }
    });

    it("is for any staff before the task is stored", async () => {
        await expect(
            ask({ other: "reviewer" }, false)
        ).resolves.toBeUndefined();
        await expect(ask({ main: "regular" }, false)).rejects.toBeInstanceOf(
            ForbiddenException
        );
    });
});
