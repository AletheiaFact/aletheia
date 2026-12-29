import { CommentService } from "./comment.service";
import { CommentController } from "./comment.controller";

const AUTHOR = "5f0000000000000000000001";
const OTHER = "5f0000000000000000000002";
const COMMENT = "5f0000000000000000000003";

const build = () => {
    const updates: any[] = [];
    class FakeCommentModel {
        static findByIdAndUpdate = vi.fn((_id: string, update: any) => {
            updates.push(update.$set);
            return { populate: async () => ({ _id }) };
        });
        static find = vi.fn(async (filter: any) =>
            filter._id.$in
                .filter((id: string) => id === COMMENT)
                .map((_id: string) => ({ _id }))
        );
        constructor(private body: Record<string, unknown>) {}
        save = async () => ({ toObject: () => ({ ...this.body }) });
    }
    const usersService = {
        getById: vi.fn(async (id: unknown) => ({
            _id: String(id),
            name: "Ana",
            badges: [],
            email: "ana@example.com",
            role: { main: "fact-checker" },
        })),
    };
    const service = new CommentService(
        FakeCommentModel as any,
        usersService as any
    );
    return { service, updates };
};

describe("CommentService (Unit)", () => {
    it("returns the name and badges of the author", async () => {
        const { service } = build();
        const comment: any = await service.create({
            comment: "c",
            text: "t",
            user: AUTHOR,
        });
        expect(comment.user).toEqual({ _id: AUTHOR, name: "Ana", badges: [] });
    });

    it("keeps the author when a comment is updated", async () => {
        const { service, updates } = build();
        await service.update(COMMENT, { resolved: true, user: OTHER } as any);
        expect(updates).toEqual([{ resolved: true }]);
    });

    it("keeps the target and the replies when a comment is updated", async () => {
        const { service, updates } = build();
        await service.update(COMMENT, {
            text: "t",
            targetId: OTHER,
            replies: [OTHER],
        } as any);
        expect(updates).toEqual([{ text: "t" }]);
    });

    it("picks the comments that belong to a target", async () => {
        const { service } = build();
        const linked = "5f0000000000000000000004";
        const kept = await service.keepCommentsOf(
            "5f0000000000000000000005" as any,
            [{ _id: linked }],
            [{ _id: linked }, { _id: COMMENT }, { _id: OTHER }, null]
        );
        expect(kept).toEqual([{ _id: linked }, { _id: COMMENT }]);
    });

    it("writes comments in the name of the person with the session", async () => {
        const { service } = build();
        const controller = new CommentController(service);
        const comment: any = await controller.create(
            { comment: "c", text: "t", user: OTHER, targetId: COMMENT },
            { user: { _id: AUTHOR } } as any
        );
        expect(comment.user._id).toBe(AUTHOR);
    });
});
