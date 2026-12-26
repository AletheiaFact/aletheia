import { Test, TestingModule } from "@nestjs/testing";
import { INestApplication } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import request from "supertest";
import { ViewController } from "./view.controller";
import { ViewService } from "./view.service";
import { CaptchaService } from "../captcha/captcha.service";
import { INSTITUTIONAL_PAGES } from "../../lib/institutional-pages";

describe("ViewController cache headers (Unit)", () => {
    let app: INestApplication;
    const render = vi.fn((_req, res, _pathname?, _query?) => {
        res.end("ok");
        return Promise.resolve();
    });

    beforeAll(async () => {
        // A local .env sets watch-dev, which turns these headers off
        vi.stubEnv("ENVIRONMENT", "production");
        const moduleRef: TestingModule = await Test.createTestingModule({
            controllers: [ViewController],
            providers: [
                {
                    provide: ViewService,
                    useValue: { render },
                },
                { provide: ConfigService, useValue: { get: () => undefined } },
                {
                    provide: CaptchaService,
                    useValue: { getClientConfig: () => ({}) },
                },
            ],
        }).compile();

        app = moduleRef.createNestApplication();
        await app.init();
    });

    afterAll(async () => {
        vi.unstubAllEnvs();
        await app?.close();
    });

    it("serves hashed /_next/static assets as immutable for a year", async () => {
        const response = await request(app.getHttpServer()).get(
            "/_next/static/chunks/framework-c17f08e07d1abc.js"
        );

        expect(response.status).toBe(200);
        expect(response.headers["cache-control"]).toBe(
            "public, max-age=31536000, immutable"
        );
    });

    it("keeps a short TTL for other /_next paths", async () => {
        const response = await request(app.getHttpServer()).get(
            "/_next/image?url=%2Flogo.png&w=64&q=75"
        );

        expect(response.status).toBe(200);
        expect(response.headers["cache-control"]).toBe("public, max-age=60");
    });

    it.each(Object.entries(INSTITUTIONAL_PAGES))(
        "renders the institutional page %s at %s",
        async (page, path) => {
            render.mockClear();

            const response = await request(app.getHttpServer()).get(
                `${path}?page=other`
            );

            expect(response.status).toBe(200);
            expect(response.headers["cache-control"]).toBe("max-age=86400");
            expect(render).toHaveBeenCalledTimes(1);
            const [, , pathname, query] = render.mock.calls[0];
            expect(pathname).toBe("/institutional-page");
            // The page id comes from the route, never from the query string
            expect(query).toEqual({ page });
        }
    );

    describe("in watch-dev", () => {
        beforeAll(() => {
            vi.stubEnv("ENVIRONMENT", "watch-dev");
        });

        afterAll(() => {
            vi.stubEnv("ENVIRONMENT", "production");
        });

        it.each([
            "/_next/static/chunks/webpack.js",
            "/_next/static/webpack/af24e60f6063e414.webpack.hot-update.json",
            "/_next/image?url=%2Flogo.png&w=64&q=75",
        ])("does not cache %s", async (url) => {
            const response = await request(app.getHttpServer()).get(url);

            expect(response.status).toBe(200);
            expect(response.headers["cache-control"]).toBe("no-store");
        });
    });
});
