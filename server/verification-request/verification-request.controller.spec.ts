import { VerificationRequestController } from "./verification-request.controller";

const stored = () => ({
    _id: "a",
    content: "text",
    email: "reader@example.org",
    auditLog: [{ field: "topics" }],
});
const sent = { _id: "a", content: "text" };

describe("VerificationRequestController responses", () => {
    const service = {
        listAll: vi.fn(async () => [stored()]),
        count: vi.fn(async () => 1),
        findAll: vi.fn(async () => [stored()]),
        findBySourceUrl: vi.fn(async () => [stored()]),
        getById: vi.fn(async () => stored()),
        findByDataHash: vi.fn(async () => ({
            ...stored(),
            group: { content: [stored()] },
        })),
        findSimilarRequests: vi.fn(async () => [stored()]),
    };
    const viewService = { render: vi.fn() };
    const controller: any = Object.create(
        VerificationRequestController.prototype
    );
    Object.assign(controller, {
        verificationRequestService: service,
        viewService,
        reviewTaskService: {
            getReviewTaskByDataHashWithUsernames: async () => null,
        },
        configService: { get: () => undefined },
        captchaService: { getClientConfig: () => ({}) },
    });

    it("sends only the public fields in lists and single reads", async () => {
        const req = { params: {} };
        const res = { vary: vi.fn(), setHeader: vi.fn() };
        const list = await controller.listAll(
            { page: 0, pageSize: 10 },
            req,
            res
        );
        expect(list.verificationRequests).toEqual([sent]);
        expect(await controller.getAll({}, req)).toEqual([sent]);
        expect(
            await controller.getAll({ sourceUrl: "https://a.b" }, req)
        ).toEqual([sent]);
        expect(await controller.getById("a", req)).toEqual(sent);
    });

    it("sends only the public fields to the review page", async () => {
        await controller.verificationRequestReviewPage(
            { url: "/", params: { dataHash: "h" } },
            { vary: vi.fn(), setHeader: vi.fn() }
        );
        const props = viewService.render.mock.calls[0][3];
        expect(props.recommendations).toEqual([sent]);
        expect(props.verificationRequest).toEqual({
            ...sent,
            group: { content: [sent] },
        });
    });
});
