import { Test, TestingModule } from "@nestjs/testing";
import { UsersController } from "./users.controller";
import { UsersService } from "./users.service";
import { ViewService } from "../view/view.service";
import { ConfigService } from "@nestjs/config";
import { UtilService } from "../util";
import { CaptchaService } from "../captcha/captcha.service";
import { AbilitiesGuard } from "../auth/ability/abilities.guard";
import { SessionOrM2MGuard } from "../auth/m2m-or-session.guard";

describe("UsersController", () => {
    let controller: UsersController;
    const usersService = {
        deleteAccount: vi.fn(),
        findAll: vi.fn(),
        getById: vi.fn(),
        getByOryId: vi.fn(),
    };
    const allowGuard = { canActivate: () => true };

    beforeAll(async () => {
        const module: TestingModule = await Test.createTestingModule({
            controllers: [UsersController],
            providers: [
                { provide: UsersService, useValue: usersService },
                { provide: ViewService, useValue: {} },
                { provide: ConfigService, useValue: { get: vi.fn() } },
                { provide: UtilService, useValue: {} },
                { provide: CaptchaService, useValue: {} },
            ],
        })
            .overrideGuard(AbilitiesGuard)
            .useValue(allowGuard)
            .overrideGuard(SessionOrM2MGuard)
            .useValue(allowGuard)
            .compile();

        controller = module.get<UsersController>(UsersController);
    });

    beforeEach(() => vi.clearAllMocks());

    it("deletes the caller's own account using the session id", async () => {
        const json = vi.fn();
        const res: any = { status: vi.fn().mockReturnValue({ json }) };
        const req: any = { user: { _id: "session-user-id" } };

        await controller.deleteMyAccount(req, res);

        expect(usersService.deleteAccount).toHaveBeenCalledWith(
            "session-user-id"
        );
        expect(res.status).toHaveBeenCalledWith(200);
        expect(json).toHaveBeenCalledWith(
            expect.objectContaining({ success: true })
        );
    });

    describe("user records", () => {
        const id = "5f0000000000000000000001";
        const record = {
            _id: { toString: () => id },
            name: "Ana",
            email: "ana@example.org",
            oryId: "ory-1",
            role: { main: "regular", other: "fact-checker" },
            totp: false,
            badges: [{ name: "badge" }],
        };
        const shared = {
            _id: record._id,
            name: record.name,
            badges: record.badges,
        };
        const read = (user: unknown, params = {}) => {
            const req = { user, params } as any;
            return Promise.all([
                controller.getUser(id, req),
                controller.getByOryId("ory-1", req),
            ]);
        };

        beforeEach(() => {
            usersService.getById.mockResolvedValue(record);
            usersService.getByOryId.mockResolvedValue(record);
        });

        it("returns the whole record to the user it belongs to", async () => {
            const user = { _id: id, role: { main: "regular" } };
            expect(await read(user)).toEqual([record, record]);
        });

        it.each(["admin", "super-admin"])(
            "returns the whole record to a main %s",
            async (role) => {
                const user = { _id: "other", role: { main: role } };
                expect(await read(user)).toEqual([record, record]);
            }
        );

        it("returns the whole record to an admin of a name space the user is in", async () => {
            const user = {
                _id: "o",
                role: { main: "regular", other: "admin" },
            };
            expect(await read(user, { namespace: "other" })).toEqual([
                record,
                record,
            ]);
        });

        it("returns name and badges to an admin of another name space", async () => {
            const user = {
                _id: "o",
                role: { main: "regular", third: "admin" },
            };
            expect(await read(user, { namespace: "third" })).toEqual([
                shared,
                shared,
            ]);
        });

        it.each(["regular", "fact-checker", "reviewer"])(
            "returns name and badges to another user (%s)",
            async (role) => {
                const user = { _id: "other", role: { main: role } };
                expect(await read(user)).toEqual([shared, shared]);
            }
        );

        it("returns name and badges to a machine client", async () => {
            const user = { isM2M: true, role: { main: "integration" } };
            expect(await read(user)).toEqual([shared, shared]);
        });

        it("chooses the fields of the user list itself", async () => {
            await controller.getAll({
                searchName: "a",
                project: { email: 1 },
            });
            expect(usersService.findAll).toHaveBeenCalledWith({
                searchName: "a",
                project: undefined,
            });
        });
    });
});
