import { BadRequestException } from "@nestjs/common";
import type { INameSpaceService } from "../../interfaces/name-space.service.interface";
import {
    accountBackends,
    AccountStack,
    idOf,
} from "../../tests/account-backends";
import { stopTestMongo } from "../../tests/mongo-contract-setup";
import { WireRecorder } from "../../tests/wire";

const parity = new WireRecorder();

afterAll(async () => {
    await stopTestMongo();
    expect(parity.incomplete()).toEqual([]);
    parity.assertAll();
});

describe.each(accountBackends)(
    "name-space contract: $name",
    ({ name, setup, makeMissingId }) => {
        let stack: AccountStack;
        let service: INameSpaceService;
        const record = (key: string, value: unknown) =>
            parity.record(key, name, value);
        const slugs = (nameSpaces: any[]) => nameSpaces.map((n) => n.slug);

        beforeEach(async () => {
            stack = await setup();
            service = stack.nameSpaces;
        }, 60_000);

        it("create stores the namespace and subscribes its users", async () => {
            const ana = await stack.seedUser({ name: "Ana" });
            const created = await service.create({
                name: "Tenant",
                slug: "tenant",
                users: [ana],
            });
            const { createTopic, addTopicSubscriber } = stack.external.novu;
            expect(createTopic).toHaveBeenCalledWith(created._id, "Tenant");
            expect(addTopicSubscriber.mock.calls[0][1].map(String)).toEqual([
                ana,
            ]);
            record("create", created);

            await service.create({ name: "Empty", slug: "empty", users: [] });
            expect(createTopic).toHaveBeenCalledTimes(2);
            expect(addTopicSubscriber).toHaveBeenCalledTimes(1);
        });

        it("listAll populates users and their badges, without deleted users", async () => {
            const badge = await stack.seedBadge(
                "First",
                await stack.seedImage()
            );
            const ana = await stack.seedUser({ name: "Ana", badges: [badge] });
            const bia = await stack.seedUser({ name: "Bia" });
            await stack.seedNameSpace("one", [bia, makeMissingId(), ana]);
            await stack.seedNameSpace("two", []);

            const nameSpaces = await service.listAll();

            expect(slugs(nameSpaces)).toEqual(["one", "two"]);
            expect(nameSpaces[0].users.map((u: any) => u.name)).toEqual([
                "Bia",
                "Ana",
            ]);
            expect(nameSpaces[0].users[1].badges[0].image.content).toBeTruthy();
            record("listAll", nameSpaces);
        });

        describe("findByUser", () => {
            it("returns the user's namespaces with user ids", async () => {
                const ana = await stack.seedUser({ name: "Ana" });
                const bia = await stack.seedUser({ name: "Bia" });
                await stack.seedNameSpace("one", [ana]);
                await stack.seedNameSpace("two", [bia]);
                await stack.seedNameSpace("three", [bia, ana]);
                const nameSpaces = await service.findByUser(ana);
                expect(slugs(nameSpaces)).toEqual(["one", "three"]);
                expect(nameSpaces[0].users.map(String)).toEqual([ana]);
                record("findByUser", nameSpaces);
                expect(await service.findByUser(makeMissingId())).toEqual([]);
            });

            it.each(["", undefined, null, "abc", { $ne: null }])(
                "is a 400 for %j",
                async (id) => {
                    await stack.seedNameSpace("one", []);
                    await expect(
                        (async () => service.findByUser(id as any))()
                    ).rejects.toBeInstanceOf(BadRequestException);
                }
            );
        });

        describe("findOne", () => {
            it("finds by slug, with user ids", async () => {
                const ana = await stack.seedUser({ name: "Ana" });
                await stack.seedNameSpace("one", [ana]);
                const found = await service.findOne({ slug: "one" });
                expect(found.users.map(idOf)).toEqual([ana]);
                record("findOne", found);
            });

            it.each(["unknown", "ONE", "on%", undefined])(
                "resolves null for the slug %j",
                async (slug) => {
                    await stack.seedNameSpace("one", []);
                    expect(await service.findOne({ slug })).toBeNull();
                }
            );
        });

        describe("getById", () => {
            it("finds the namespace or resolves null", async () => {
                const id = await stack.seedNameSpace("one", []);
                expect((await service.getById(id)).slug).toBe("one");
                expect(await service.getById(makeMissingId())).toBeNull();
            });

            it("is a 400 for a malformed id", async () => {
                await expect(
                    (async () => service.getById("abc"))()
                ).rejects.toBeInstanceOf(BadRequestException);
            });
        });

        describe("update", () => {
            it("replaces name, slug and users", async () => {
                const ana = await stack.seedUser({ name: "Ana" });
                const bia = await stack.seedUser({ name: "Bia" });
                const id = await stack.seedNameSpace("one", [ana]);
                await service.update(id, {
                    _id: id,
                    name: "Two",
                    slug: "two",
                    users: [bia] as any,
                });
                const stored = await service.getById(id);
                expect(stored).toMatchObject({ name: "Two", slug: "two" });
                expect(stored.users.map(String)).toEqual([bia]);
                expect(stack.external.novu.createTopic).toHaveBeenCalledWith(
                    id,
                    "Two"
                );
                expect(
                    stack.external.novu.addTopicSubscriber.mock.calls[0][1].map(
                        String
                    )
                ).toEqual([bia]);
            });

            it("keeps the Novu topic that exists", async () => {
                const id = await stack.seedNameSpace("one", []);
                stack.external.novu.getTopic.mockResolvedValue({ key: id });
                await service.update(id, {
                    _id: id,
                    name: "One",
                    slug: "one",
                    users: [],
                });
                expect(stack.external.novu.createTopic).not.toHaveBeenCalled();
            });

            it("resolves null for a missing namespace", async () => {
                const id = makeMissingId();
                expect(
                    await service.update(id, {
                        _id: id,
                        name: "x",
                        slug: "x",
                        users: [],
                    })
                ).toBeNull();
            });
        });
    }
);
