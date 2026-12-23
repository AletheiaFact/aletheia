import {
    ExecutionContext,
    NotFoundException,
    UnauthorizedException,
} from "@nestjs/common";
import { Types } from "mongoose";
import dbConfig from "../../config/db.config";
import { legacyIdToUuid } from "../../database/postgres/legacy-id";
import { NameSpaceGuard } from "./name-space.guard";

const mockToSession = vi.hoisted(() => vi.fn());
vi.mock("@ory/client", () => ({
    Configuration: vi.fn().mockImplementation(function () {
        return {};
    }),
    FrontendApi: vi.fn().mockImplementation(function () {
        return { toSession: mockToSession };
    }),
}));

const LEGACY_ID = "507f1f77bcf86cd799439011";
const OTHER_LEGACY_ID = "507f1f77bcf86cd799439012";
const UUID = "5f0f7c52-6c0e-4c57-9d3e-000000000001";

describe("NameSpaceGuard", () => {
    const backend = dbConfig.type;
    const findOne = vi.fn();
    const guard = new NameSpaceGuard(
        { get: vi.fn() } as any,
        { findOne } as any
    );

    const contextFor = (namespace?: string, cookie?: string) =>
        ({
            switchToHttp: () => ({
                getRequest: () => ({
                    params: { namespace },
                    header: () => cookie,
                }),
            }),
        } as unknown as ExecutionContext);
    const enter = () => guard.canActivate(contextFor("tenant", "session=x"));
    const sessionOf = (user_id?: unknown) =>
        mockToSession.mockResolvedValue({
            data: { identity: { traits: { user_id } } },
        });

    beforeEach(() => {
        mockToSession.mockReset();
        findOne.mockReset();
    });
    afterEach(() => {
        dbConfig.type = backend;
    });

    it("lets routes without a namespace through", async () => {
        expect(await guard.canActivate(contextFor())).toBe(true);
        expect(mockToSession).not.toHaveBeenCalled();
    });

    it("denies a namespace route without a cookie", async () => {
        await expect(
            guard.canActivate(contextFor("tenant"))
        ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it("is a 404 for an unknown namespace", async () => {
        sessionOf(UUID);
        findOne.mockResolvedValue(null);
        await expect(enter()).rejects.toBeInstanceOf(NotFoundException);
    });

    describe("on Mongo", () => {
        beforeEach(() => {
            dbConfig.type = "mongodb";
            findOne.mockResolvedValue({
                users: [new Types.ObjectId(LEGACY_ID)],
            });
        });

        it("admits a member", async () => {
            sessionOf(LEGACY_ID);
            expect(await enter()).toBe(true);
        });

        it.each([OTHER_LEGACY_ID, legacyIdToUuid(LEGACY_ID), undefined, ""])(
            "denies %j",
            async (id) => {
                sessionOf(id);
                await expect(enter()).rejects.toBeInstanceOf(
                    UnauthorizedException
                );
            }
        );
    });

    describe("on Postgres", () => {
        beforeEach(() => {
            dbConfig.type = "postgres";
            findOne.mockResolvedValue({
                users: [legacyIdToUuid(LEGACY_ID), UUID],
            });
        });

        it.each([UUID, LEGACY_ID, legacyIdToUuid(LEGACY_ID)])(
            "admits the member %s",
            async (id) => {
                sessionOf(id);
                expect(await enter()).toBe(true);
            }
        );

        it.each([
            OTHER_LEGACY_ID,
            "5f0f7c52-6c0e-4c57-9d3e-000000000002",
            "undefined",
            "",
            null,
            undefined,
            {},
        ])("denies %j", async (id) => {
            sessionOf(id);
            await expect(enter()).rejects.toBeInstanceOf(UnauthorizedException);
        });

        it("does not match a missing id with a broken member entry", async () => {
            findOne.mockResolvedValue({ users: [undefined, null] });
            sessionOf(undefined);
            await expect(enter()).rejects.toBeInstanceOf(UnauthorizedException);
        });
    });
});
