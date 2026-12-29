import { NotFoundException } from "@nestjs/common";
import { ClaimController } from "../claim/claim.controller";
import { ClaimRevisionController } from "../claim/claim-revision/claim-revision.controller";
import { ClaimReviewController } from "../claim-review/claim-review.controller";
import { PersonalityController } from "../personality/personality.controller";
import { SourceController } from "../source/source.controller";

const HASH = "a".repeat(32);

const as = (role?: Record<string, string>): any => ({
    url: "/",
    params: {},
    ...(role && { user: { _id: "u", role } }),
});
const visitor = as();
const regular = as({ main: "regular" });
const admin = as({ main: "admin" });
const response = (): any => ({ vary: vi.fn(), setHeader: vi.fn() });
const controllerWith = <T>(type: { prototype: T }, parts: object): any =>
    Object.assign(Object.create(type.prototype as object), {
        logger: { log: vi.fn(), error: vi.fn() },
        configService: { get: () => undefined },
        captchaService: { getClientConfig: () => ({}) },
        historyService: { getDescriptionForHide: async () => "" },
        featureFlagService: new Proxy({}, { get: () => () => false }),
        ...parts,
    });

describe("Lists of hidden content", () => {
    const claimService = {
        listAll: vi.fn(async () => ({ data: [], total: 0 })),
    };
    const claimReviewService = {
        listAll: vi.fn(async () => ({ data: [], total: 0 })),
    };
    const personalityService = { combinedListAll: vi.fn(async () => ({})) };
    const query: any = { page: 0, pageSize: 5, order: "asc", isHidden: true };

    const asked = {
        claims: async (req: any, nameSpace = "main") => {
            const controller = controllerWith(ClaimController, {
                claimService,
            });
            await controller.listAll({ ...query, nameSpace }, req, response());
            return (claimService.listAll.mock.lastCall as any)[3].isHidden;
        },
        reviews: async (req: any, nameSpace = "main") => {
            const controller = controllerWith(ClaimReviewController, {
                claimReviewService,
            });
            await controller.listAll({ ...query, nameSpace }, req, response());
            return (claimReviewService.listAll.mock.lastCall as any)[0].query
                .isHidden;
        },
        personalities: async (req: any) => {
            const controller = controllerWith(PersonalityController, {
                personalityService,
            });
            await controller.listAll(query, req, response());
            return (personalityService.combinedListAll.mock.lastCall as any)[0]
                .isHidden;
        },
    };

    it.each(Object.keys(asked) as (keyof typeof asked)[])(
        "gives hidden %s only to the people who manage them",
        async (list) => {
            expect(await asked[list](visitor)).toBe(false);
            expect(await asked[list](regular)).toBe(false);
            expect(await asked[list](admin)).toBe(true);
        }
    );

    it("looks at the role in the name space of the list", async () => {
        expect(await asked.claims(admin, "other")).toBe(false);
        expect(await asked.reviews(admin, "other")).toBe(false);
    });
});

describe("Revision of a claim", () => {
    const build = (visible: number) =>
        controllerWith(ClaimRevisionController, {
            claimRevisionService: {
                getRevisionById: async () => ({
                    claimId: "c",
                    content: [{ type: "Debate", transcriptTurns: [{}] }],
                }),
            },
            claimService: { count: async () => visible },
        });

    it("comes without the transcript turns", async () => {
        const revision = await build(1).getById("r", visitor, response());
        expect(revision.content).toEqual([{ type: "Debate" }]);
    });

    it("is not found when the claim is hidden or deleted", async () => {
        await expect(
            build(0).getById("r", regular, response())
        ).rejects.toBeInstanceOf(NotFoundException);
        await expect(
            build(0).getById("r", admin, response())
        ).resolves.toBeTruthy();
    });
});

describe("Review page", () => {
    const reviewTask = {
        reportModel: "Fact-checking",
        machine: {
            value: "submitted",
            context: { reviewData: { summary: "unpublished", usersId: ["u"] } },
        },
    };
    const pageProps = async (req: any) => {
        const res = response();
        const viewService = { render: vi.fn() };
        const controller = controllerWith(SourceController, {
            viewService,
            sourceService: { getByDataHash: async () => ({ data_hash: HASH }) },
            reviewTaskService: {
                getReviewTaskByDataHashWithUsernames: async () => reviewTask,
            },
            claimReviewService: { getReviewByDataHash: async () => null },
        });
        await controller.sourceReviewPage(req, res);
        return { props: viewService.render.mock.calls[0][3], res };
    };

    it("sends a visitor how far the review is and nothing of its content", async () => {
        const { props, res } = await pageProps(visitor);
        expect(props.reviewTask.machine.value).toBe("submitted");
        expect(JSON.stringify(props.reviewTask)).not.toContain("unpublished");
        expect(res.vary).toHaveBeenCalledWith("Cookie");
        expect(res.setHeader).not.toHaveBeenCalled();
    });

    it("sends the whole task with a session, for no cache to keep", async () => {
        const { props, res } = await pageProps(regular);
        expect(props.reviewTask).toBe(reviewTask);
        expect(res.setHeader).toHaveBeenCalledWith(
            "Cache-Control",
            "private, no-store"
        );
    });
});

describe("Hidden personalities of a claim", () => {
    const shown = { _id: "p1", name: "Ana" };
    const hidden = { _id: "p2", name: "Rui", isHidden: true };
    const claimPage = (personalities: unknown[]) => {
        const render = vi.fn();
        const controller = controllerWith(ClaimController, {
            claimService: {
                getById: async () => ({ _id: "c", slug: "s", personalities }),
                getByClaimSlug: async () => ({ slug: "s", personalities }),
            },
            viewService: { render },
        });
        const res = { ...response(), redirect: vi.fn() };
        return { controller, res, render };
    };

    it("leaves them out for everyone but admins", async () => {
        for (const [req, expected] of [
            [visitor, [shown]],
            [regular, [shown]],
            [admin, [shown, hidden]],
        ]) {
            const { controller, res, render } = claimPage([shown, hidden]);
            const claim = await controller.getById("c", {}, req, res);
            expect(claim.personalities).toEqual(expected);

            await controller.getDebate(req, res);
            expect(render.mock.calls[0][3].claim.personalities).toEqual(
                expected
            );
            expect(res.vary).toHaveBeenCalledWith("Cookie");
        }
    });

    it("sends the reader to the page of a personality they may see", async () => {
        const { controller, res } = claimPage([hidden, shown]);
        await controller.imageClaimPage(visitor, res);
        expect(res.redirect).toHaveBeenCalledWith("/personality/ana/claim/s");
    });

    it("has no page for a claim of a hidden personality", async () => {
        const { controller, res } = claimPage([hidden]);
        await expect(
            controller.imageClaimPage(visitor, res)
        ).rejects.toBeInstanceOf(NotFoundException);
        expect(res.redirect).not.toHaveBeenCalled();
    });
});
