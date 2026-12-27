import { INestApplication } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { SitemapController } from "./sitemap.controller";
import { SitemapService } from "./sitemap.service";

vi.mock("./sitemap.service", () => ({ SitemapService: class {} }));

describe("GET /sitemap.xml", () => {
    let app: INestApplication;

    beforeAll(async () => {
        const moduleRef = await Test.createTestingModule({
            controllers: [SitemapController],
            providers: [
                {
                    provide: SitemapService,
                    useValue: {
                        getSitemap: async (hostname: string) =>
                            Buffer.from(`<loc>${hostname}/about</loc>`),
                    },
                },
                {
                    provide: ConfigService,
                    useValue: {
                        getOrThrow: () => "https://configured.example",
                    },
                },
            ],
        }).compile();
        app = moduleRef.createNestApplication();
        await app.init();
    });

    afterAll(async () => {
        await app.close();
    });

    it("serves XML linking to the configured base url, not the Host header", async () => {
        const response = await request(app.getHttpServer())
            .get("/sitemap.xml")
            .set("Host", "attacker.example")
            .buffer(true)
            .expect(200)
            .expect("Content-Type", /text\/xml/);

        expect(response.text).toBe(
            "<loc>https://configured.example/about</loc>"
        );
    });
});
