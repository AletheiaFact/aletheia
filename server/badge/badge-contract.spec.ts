import { randomUUID } from "crypto";
import { Types } from "mongoose";
import type { IBadgeService } from "../interfaces/badge.service.interface";
import { MongoBadgeService } from "./mongo/badge.service";
import { PostgresBadgeService } from "./postgres/badge.service";
import {
    getTestBadgeModel,
    missingMongoId,
    resetTestBadges,
    stopTestMongo,
} from "../tests/mongo-contract-setup";
import { accountBackends } from "../tests/account-backends";
import { WireRecorder } from "../tests/wire";
import { getTestDrizzle, resetTestDrizzle } from "../tests/postgres-setup";

type Backend = "postgres" | "mongodb";

const idOf = (x: any): string => {
    const value = x?._id ?? x?.id;
    expect(value).toBeDefined();
    return String(value);
};

const backends: Array<{
    name: Backend;
    setup: () => Promise<IBadgeService>;
    makeImageId: () => string;
    makeMissingId: () => string;
}> = [
    {
        name: "postgres",
        setup: async () => {
            await resetTestDrizzle();
            const db = await getTestDrizzle();
            return new PostgresBadgeService(db) as unknown as IBadgeService;
        },
        makeImageId: () => randomUUID(),
        makeMissingId: () => randomUUID(),
    },
    {
        name: "mongodb",
        setup: async () => {
            const model = await getTestBadgeModel();
            await resetTestBadges();
            return new MongoBadgeService(
                model as any
            ) as unknown as IBadgeService;
        },
        makeImageId: () => new Types.ObjectId().toString(),
        makeMissingId: missingMongoId,
    },
];

const parity = new WireRecorder();

afterAll(async () => {
    await stopTestMongo();
    expect(parity.incomplete()).toEqual([]);
    parity.assertAll();
});

describe.each(backends)(
    "badge contract: $name",
    ({ name, setup, makeImageId, makeMissingId }) => {
        let service: IBadgeService;

        beforeEach(async () => {
            service = await setup();
        }, 60_000);

        const input = (overrides: Record<string, any> = {}) => ({
            name: "Fact-checker",
            description: "Verified 10 claims",
            image: { _id: makeImageId() },
            ...overrides,
        });

        describe("create", () => {
            it("stores name, description and the image id and exposes _id", async () => {
                const body = input();
                const created = await service.create(body);
                expect(idOf(created)).toBeTruthy();
                expect(created.name).toBe("Fact-checker");
                expect(created.description).toBe("Verified 10 claims");
                expect(String(created.image)).toBe(body.image._id);
                expect(created.createdAt).toBeInstanceOf(Date);
                parity.record("create", name, created);
            });

            it("ignores created_at and users from the request body", async () => {
                const created: any = await service.create(
                    input({
                        created_at: "2020-01-01T00:00:00.000Z",
                        users: [{ _id: "u1" }],
                    })
                );
                expect(created.users).toBeUndefined();
                expect(created.created_at).toBeUndefined();
                expect(created.createdAt.getFullYear()).toBeGreaterThan(2020);
            });
        });

        describe("getById", () => {
            it("returns the badge for an existing id", async () => {
                const created = await service.create(input());
                const found = await service.getById(idOf(created));
                expect(idOf(found)).toBe(idOf(created));
                expect(found.name).toBe("Fact-checker");
                parity.record("getById", name, found);
            });

            it("returns null for a missing id", async () => {
                expect(await service.getById(makeMissingId())).toBeNull();
            });
        });

        describe("update", () => {
            it("replaces name, description and image and returns the updated badge", async () => {
                const created = await service.create(input());
                const newImageId = makeImageId();
                const updated = await service.update({
                    _id: idOf(created),
                    name: "Reviewer",
                    description: "Reviewed 5 claims",
                    image: { _id: newImageId },
                });
                expect(idOf(updated)).toBe(idOf(created));
                expect(updated.name).toBe("Reviewer");
                expect(updated.description).toBe("Reviewed 5 claims");
                expect(String(updated.image)).toBe(newImageId);
                parity.record("update", name, updated);

                const found = await service.getById(idOf(created));
                expect(found.name).toBe("Reviewer");
                expect(String(found.image)).toBe(newImageId);
            });

            it("drops unknown fields from the update", async () => {
                const created = await service.create(input());
                const updated: any = await service.update({
                    _id: idOf(created),
                    name: "Reviewer",
                    description: "Reviewed 5 claims",
                    image: { _id: makeImageId() },
                    users: [{ _id: "u1" }],
                });
                expect(updated.users).toBeUndefined();
            });

            it("returns null for a missing id", async () => {
                const result = await service.update({
                    _id: makeMissingId(),
                    name: "Reviewer",
                    description: "x",
                    image: { _id: makeImageId() },
                });
                expect(result).toBeNull();
            });
        });
    }
);

describe.each(accountBackends)(
    "badge listAll contract: $name",
    ({ name, setup, makeMissingId }) => {
        it("lists badges with their image and the ids of their holders", async () => {
            const stack = await setup();
            const image = await stack.seedImage();
            const first = await stack.seedBadge("First", image);
            const second = await stack.seedBadge("Second", image);
            await stack.seedBadge("Broken image", makeMissingId());
            const ana = await stack.seedUser({
                name: "Ana",
                badges: [first, second],
            });
            const bia = await stack.seedUser({ name: "Bia", badges: [first] });

            const badges: any[] = await stack.badges.listAll();

            expect(badges.map((b) => b.name)).toEqual([
                "First",
                "Second",
                "Broken image",
            ]);
            expect(badges[0].users.map((u: any) => String(u._id))).toEqual([
                ana,
                bia,
            ]);
            // The endpoint is public: ids only, no other user field.
            expect(Object.keys(badges[0].users[0])).toEqual(["_id"]);
            expect(badges[1].users).toHaveLength(1);
            expect(badges[0].image.content).toBe(
                "https://example.org/badge.png"
            );
            expect(badges[2].image ?? null).toBeNull();
            expect(badges[2].users).toEqual([]);
            parity.record("listAll", name, badges);
        }, 60_000);
    }
);
