import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { CommentController } from "./comment.controller";
import { CommentService } from "./comment.service";
import { AbilitiesGuard } from "../../auth/ability/abilities.guard";

vi.mock("./comment.service", () => ({ CommentService: class {} }));

const id = "64b7f0c2a1b2c3d4e5f60718";

describe("PUT /api/comment/:id", () => {
    let app: INestApplication;
    const update = vi.fn().mockResolvedValue({});

    beforeAll(async () => {
        const moduleRef = await Test.createTestingModule({
            controllers: [CommentController],
            providers: [{ provide: CommentService, useValue: { update } }],
        })
            .overrideGuard(AbilitiesGuard)
            .useValue({ canActivate: () => true })
            .compile();
        app = moduleRef.createNestApplication();
        // Same options as server/main.ts
        app.useGlobalPipes(
            new ValidationPipe({
                transform: true,
                transformOptions: { enableImplicitConversion: true },
                whitelist: true,
                forbidNonWhitelisted: true,
            })
        );
        await app.init();
    });

    afterEach(() => update.mockClear());

    afterAll(async () => {
        await app.close();
    });

    it("saves a resolve", async () => {
        await request(app.getHttpServer())
            .put(`/api/comment/${id}`)
            .send({ resolved: true })
            .expect(200);

        expect(update).toHaveBeenCalledWith(id, { resolved: true });
    });

    it("rejects a field a client cannot change", async () => {
        await request(app.getHttpServer())
            .put(`/api/comment/${id}`)
            .send({ targetId: id })
            .expect(400);

        expect(update).not.toHaveBeenCalled();
    });

    it.each(["text", "comment"])(
        "rejects an object in %s instead of saving it as a string",
        async (field) => {
            await request(app.getHttpServer())
                .put(`/api/comment/${id}`)
                .send({ [field]: { $gt: "" } })
                .expect(400);

            expect(update).not.toHaveBeenCalled();
        }
    );
});
