import { ArgumentMetadata, ValidationPipe } from "@nestjs/common";
import mongoose, { Types } from "mongoose";
import { CreateNameSpaceDTO } from "./dto/create-namespace.dto";
import { UpdateNameSpaceDTO } from "./dto/update-name-space.dto";
import {
    NameSpace,
    NameSpaceDocument,
    NameSpaceSchema,
} from "./schemas/name-space.schema";
import { NameSpaceService } from "./name-space.service";
import {
    getTestClaimModels,
    stopTestMongo,
} from "../../tests/mongo-contract-setup";

describe("NameSpace type", () => {
    let model: mongoose.Model<NameSpaceDocument>;
    let service: NameSpaceService;

    beforeAll(async () => {
        const { claim } = await getTestClaimModels();
        model = claim.db.model<NameSpaceDocument>(
            NameSpace.name,
            NameSpaceSchema
        );
        service = new NameSpaceService(model, {
            createTopic: vi.fn(),
            getTopic: vi.fn(),
            addTopicSubscriber: vi.fn(),
        } as any);
    }, 60_000);

    afterAll(stopTestMongo);

    it("exposes the calculated category on reads of old documents", async () => {
        const { insertedId } = await model.collection.insertOne({
            name: "Test environment",
            slug: "test-environment",
            users: [],
        });

        const read = JSON.parse(
            JSON.stringify(await service.getById(String(insertedId)))
        );

        expect(read).not.toHaveProperty("type");
        expect(read).toMatchObject({ isCore: false, namespaceType: "test" });
    });

    it("stores a type and never the calculated fields", async () => {
        const created = await service.create({
            name: "Turma 1",
            slug: "turma-1",
            users: [],
            type: "course",
        });

        // What the controller sends on an update that omits `type`
        await service.update(String(created._id), {
            ...created.toObject(),
            name: "Turma 2",
        } as any);

        const raw = await model.collection.findOne({ _id: created._id });
        expect(raw).toMatchObject({ name: "Turma 2", type: "course" });
        expect(raw).not.toHaveProperty("isCore");
        expect(raw).not.toHaveProperty("namespaceType");

        const read = await service.findOne({ slug: "turma-1" });
        expect(read!.toJSON()).toMatchObject({
            type: "course",
            isCore: false,
            namespaceType: "course",
        });
    });

    it("keeps main as core", () => {
        expect(
            new model({ name: "Main", slug: "main" }).toJSON()
        ).toMatchObject({ isCore: true, namespaceType: "core" });
    });

    describe("DTO", () => {
        // Same options as server/main.ts
        const pipe = new ValidationPipe({
            transform: true,
            transformOptions: { enableImplicitConversion: true },
            whitelist: true,
            forbidNonWhitelisted: true,
        });
        const create: ArgumentMetadata = {
            type: "body",
            metatype: CreateNameSpaceDTO,
        };
        const update: ArgumentMetadata = {
            type: "body",
            metatype: UpdateNameSpaceDTO,
        };

        it("accepts a type and stays optional", async () => {
            await expect(
                pipe.transform({ name: "A", users: [], type: "course" }, create)
            ).resolves.toMatchObject({ type: "course" });
            const untyped = await pipe.transform(
                { name: "A", users: [] },
                create
            );
            expect(untyped.type).toBeUndefined();
            const _id = String(new Types.ObjectId());
            await expect(
                pipe.transform({ _id, type: "event" }, update)
            ).resolves.toMatchObject({ type: "event" });
        });

        it("rejects unknown types and core, which is reserved for main", async () => {
            for (const type of ["core", "banana"]) {
                await expect(
                    pipe.transform({ name: "A", users: [], type }, create)
                ).rejects.toMatchObject({ status: 400 });
            }
        });
    });
});
