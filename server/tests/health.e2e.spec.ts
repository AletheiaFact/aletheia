import { createServer, Server } from "http";
import { AddressInfo } from "net";
import request from "supertest";
import { Test } from "@nestjs/testing";
import { Logger } from "@nestjs/common";
import { getConnectionToken } from "@nestjs/mongoose";
import type { Connection } from "mongoose";
import { AppModule } from "../app.module";
import {
    DATABASE_CACHE_MS,
    IDENTITY_CACHE_MS,
} from "../health/health.indicators";
import { TestConfigOptions } from "./utils/TestConfigOptions";

/**
 * Runs the whole app with its REAL guards (no guard is mocked) against a fake
 * Ory, so it proves that neither a session lookup nor the throttler can change
 * what a Kubernetes probe sees.
 */
describe("Health checks (e2e)", () => {
    let app: any;
    let connection: Connection;
    let ory: Server;
    let oryRequests: string[];
    let oryReply: number | "hang";
    let clock: number;

    beforeAll(async () => {
        ory = createServer((req, res) => {
            oryRequests.push(req.url!);
            if (oryReply !== "hang") {
                res.writeHead(oryReply).end();
            }
        });
        await new Promise<void>((resolve) =>
            ory.listen(0, "127.0.0.1", resolve)
        );

        const moduleFixture = await Test.createTestingModule({
            imports: [
                AppModule.register({
                    ...TestConfigOptions.config,
                    throttle: { ttl: 60, limit: 2 },
                    authentication_type: "ory",
                    override_public_routes: true,
                    ory: {
                        ...TestConfigOptions.config.ory,
                        url: `http://127.0.0.1:${
                            (ory.address() as AddressInfo).port
                        }`,
                    },
                    db: {
                        ...TestConfigOptions.config.db,
                        connection_uri: process.env.MONGO_URI!,
                    },
                }),
            ],
        }).compile();
        app = moduleFixture.createNestApplication();
        // Listening here, not once per supertest call, lets requests overlap.
        await app.listen(0, "127.0.0.1");
        connection = moduleFixture.get(getConnectionToken());
        clock = Date.now();
    });

    beforeEach(() => {
        oryRequests = [];
        oryReply = 200;
        // Step over the answers that the previous test left in the cache.
        clock += Math.max(DATABASE_CACHE_MS, IDENTITY_CACHE_MS) + 1;
        vi.spyOn(Date, "now").mockImplementation(() => clock);
        vi.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    afterAll(async () => {
        await app?.close();
        ory.closeAllConnections();
        await new Promise((resolve) => ory.close(resolve));
    });

    const get = (path: string) => request(app.getHttpServer()).get(path);

    const failMongoPing = () =>
        vi
            .spyOn(connection.db, "command")
            .mockRejectedValue(
                new Error("connect ECONNREFUSED mongodb://user:pass@db:27017")
            );

    describe.each(["/api/health", "/api/health/live"])("GET %s", (path) => {
        it("answers without asking any dependency, even when all are down", async () => {
            oryReply = "hang";
            const ping = failMongoPing();

            const response = await get(path)
                .set("Cookie", "ory_session=abc")
                .set("Authorization", "Bearer some-token")
                .expect(200);

            expect(response.body).toEqual({ status: "ok" });
            expect(response.headers["cache-control"]).toBe("no-store");
            expect(oryRequests).toEqual([]);
            expect(ping).not.toHaveBeenCalled();
        });
    });

    describe("GET /api/health/ready", () => {
        it("is ok when MongoDB and Kratos answer", async () => {
            const response = await get("/api/health/ready").expect(200);

            expect(response.body).toEqual({
                status: "ok",
                checks: { database: "up", identity: "up" },
            });
            expect(response.headers["cache-control"]).toBe("no-store");
            expect(oryRequests).toEqual(["/health/ready"]);
        });

        it("answers 503 when MongoDB is down, without leaking the reason", async () => {
            failMongoPing();

            const response = await get("/api/health/ready").expect(503);

            expect(response.body).toEqual({
                status: "error",
                checks: { database: "down", identity: "up" },
            });
        });

        it("recovers when MongoDB answers again", async () => {
            const ping = failMongoPing();
            await get("/api/health/ready").expect(503);

            ping.mockRestore();
            clock += DATABASE_CACHE_MS;

            await get("/api/health/ready").expect(200);
        });

        it.each([500, 503, "hang"] as const)(
            "stays in the load balancer, as degraded, when Kratos replies %s",
            async (reply) => {
                oryReply = reply;

                const response = await get("/api/health/ready").expect(200);

                expect(response.body).toEqual({
                    status: "degraded",
                    checks: { database: "up", identity: "down" },
                });
            }
        );

        it("counts a 404 from Kratos as reachable", async () => {
            oryReply = 404;

            const response = await get("/api/health/ready").expect(200);

            expect(response.body.status).toBe("ok");
        });

        it("does not look up the caller's session or token", async () => {
            await get("/api/health/ready")
                .set("Cookie", "ory_session=abc")
                .set("Authorization", "Bearer some-token")
                .expect(200);

            expect(oryRequests).toEqual(["/health/ready"]);
        });

        it("turns a burst of requests into one ping per dependency", async () => {
            const ping = vi.spyOn(connection.db, "command");

            await Promise.all(
                Array.from({ length: 10 }, () =>
                    get("/api/health/ready").expect(200)
                )
            );

            expect(ping).toHaveBeenCalledTimes(1);
            expect(oryRequests).toHaveLength(1);
        });
    });

    it("is not throttled, unlike the other routes", async () => {
        for (let i = 0; i < 2; i++) {
            await get("/robots.txt");
        }
        await get("/robots.txt").expect(429);

        for (const path of [
            "/api/health",
            "/api/health/live",
            "/api/health/ready",
        ]) {
            for (let i = 0; i < 4; i++) {
                await get(path).expect(200);
            }
        }
    });
});
