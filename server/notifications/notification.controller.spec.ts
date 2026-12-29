import { ForbiddenException } from "@nestjs/common";
import { NotificationController } from "./notification.controller";

describe("NotificationController.getTokens", () => {
    const notificationService = {
        generateHmacHash: vi.fn().mockReturnValue("hash"),
    };
    const configService = { get: vi.fn().mockReturnValue("app-id") };
    const controller = new NotificationController(
        notificationService as any,
        configService as any
    );

    beforeEach(() => vi.clearAllMocks());

    it("returns the token of the caller", async () => {
        await expect(
            controller.getTokens("u1", { user: { _id: "u1" } } as any)
        ).resolves.toEqual({
            hmacHash: "hash",
            applicationIdentifier: "app-id",
        });
    });

    it.each([
        ["another user", { _id: "u2", role: { main: "admin" } }],
        ["a machine client", { isM2M: true, role: { main: "integration" } }],
        ["no user", undefined],
    ])("refuses %s", async (_, user) => {
        await expect(
            controller.getTokens("u1", { user } as any)
        ).rejects.toBeInstanceOf(ForbiddenException);
        expect(notificationService.generateHmacHash).not.toHaveBeenCalled();
    });
});
