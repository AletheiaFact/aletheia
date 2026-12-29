import {
    connect,
    factChecker,
    HASH_A,
    m2m,
    OTHER_USER_ID,
    regular,
    USER_ID,
} from "./harness";
import type { Session } from "./harness";

describe("MCP adversarial: caller-scoped queue reads", () => {
    let session: Session;
    afterEach(async () => session?.close());

    it.each([
        ["next_cross_checking", "crossCheckerId"],
        ["list_my_review_tasks", "reviewerId"],
    ])("%s only returns the caller's own tasks", async (tool, field) => {
        session = await connect(factChecker);
        await session.call(tool, { [field]: OTHER_USER_ID });
        const [filter] =
            session.mocks.reviewTaskService.findOldest.mock.calls[0];
        expect(String(filter[`machine.context.reviewData.${field}`])).toBe(
            USER_ID
        );
        expect(filter.nameSpace).toBe("main");
    });

    it.each([
        ["assigned", { assigned: true, crossChecked: false, reviewed: false }],
        ["reviewed", { assigned: false, crossChecked: false, reviewed: true }],
    ])(
        "list_review_tasks mine=%s narrows to the caller",
        async (mine, filterUser) => {
            session = await connect(factChecker);
            await session.call("list_review_tasks", {
                reviewTaskType: "Claim",
                mine,
            });
            expect(
                session.mocks.reviewTaskService.listAll.mock.calls[0][0]
                    .filterUser
            ).toEqual(filterUser);
        }
    );

    it("list_review_tasks mine needs a user session", async () => {
        session = await connect(m2m);
        const res = await session.call("list_review_tasks", {
            reviewTaskType: "Claim",
            mine: "assigned",
        });
        expect(res.isError).toBe(true);
        expect(session.mocks.reviewTaskService.listAll).not.toHaveBeenCalled();
    });

    describe("the content of one task", () => {
        const taskOf = (userId: string) => ({
            _id: "t1",
            data_hash: HASH_A,
            nameSpace: "main",
            reportModel: "Fact-checking",
            reviewTaskType: "Claim",
            machine: {
                value: "assigned",
                context: {
                    reviewData: { usersId: [userId], summary: "in writing" },
                },
            },
        });
        const read = async (caller: any, tool: string, userId: string) => {
            session = await connect(caller);
            const task = taskOf(userId);
            const { reviewTaskService } = session.mocks;
            reviewTaskService.getById.mockResolvedValue(task);
            reviewTaskService.getReviewTaskByDataHash.mockResolvedValue(task);
            return session.call(tool, {
                reviewTaskId: "t1",
                dataHash: HASH_A,
            });
        };

        it.each([
            [factChecker, OTHER_USER_ID],
            [regular, USER_ID],
        ])("is whole for who works on it", async (caller, assignee) => {
            for (const tool of ["get_review_task", "get_review_log"]) {
                const res = await read(caller, tool, assignee);
                expect(res.isError).toBeFalsy();
                expect(JSON.stringify(res)).toContain("in writing");
                await session.close();
            }
        });

        it("is its progress for other accounts", async () => {
            const res = await read(regular, "get_review_task", OTHER_USER_ID);
            expect(JSON.stringify(res)).toContain("assigned");
            expect(JSON.stringify(res)).not.toContain("in writing");
        });

        it("has no form for other accounts", async () => {
            const res = await read(regular, "get_review_log", OTHER_USER_ID);
            expect(res.isError).toBe(true);
            expect(JSON.stringify(res)).not.toContain("in writing");
        });
    });
});
