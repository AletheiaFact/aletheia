import request from "supertest";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { AbilityFactory, Roles } from "../auth/ability/ability.factory";
import { StatsController } from "./stats.controller";
import { StatsService } from "./stats.service";
import { ReviewTaskMetricsService } from "./review-task-metrics.service";

const ROUTE = "/api/stats/review-task-metrics";
const REPORT = {
    asOf: "2026-12-01T00:00:00.000Z",
    metrics: [],
    scopes: [],
    cohorts: [],
    reconciliation: [],
    counts: {},
};

const admin = { _id: "a", role: { main: Roles.Admin } };

describe("GET api/stats/review-task-metrics", () => {
    let app: INestApplication;
    const metricsService = { getMetrics: vi.fn() };

    beforeAll(async () => {
        const moduleRef = await Test.createTestingModule({
            controllers: [StatsController],
            providers: [
                { provide: StatsService, useValue: {} },
                { provide: ReviewTaskMetricsService, useValue: metricsService },
                // The route's own guard (M2MOrAbilitiesGuard) runs for real.
                AbilityFactory,
            ],
        }).compile();
        app = moduleRef.createNestApplication();
        // Stands in for the global session guard: the user comes in a header.
        app.use((req, _res, next) => {
            const user = req.headers["x-test-user"];
            if (typeof user === "string") {
                req.user = JSON.parse(user);
            }
            next();
        });
        // Mirror server/main.ts: the Zod pipe must coexist with this one.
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

    afterAll(async () => {
        await app.close();
    });

    beforeEach(() => {
        metricsService.getMetrics.mockReset().mockResolvedValue(REPORT);
    });

    const get = (query = "", user: object | null = admin) => {
        const call = request(app.getHttpServer()).get(`${ROUTE}${query}`);
        return user ? call.set("x-test-user", JSON.stringify(user)) : call;
    };

    describe("query", () => {
        it("needs no parameter", async () => {
            const res = await get().expect(200);

            expect(res.body).toEqual(REPORT);
            expect(metricsService.getMetrics).toHaveBeenCalledWith({});
        });

        it("reads the cut-off as an instant and drops unknown keys", async () => {
            await get(
                "?asOf=2026-07-03T00:00:00-03:00&publishedAtPolicy=latest&_=1"
            ).expect(200);

            expect(metricsService.getMetrics).toHaveBeenCalledWith({
                asOf: Date.parse("2026-07-03T03:00:00Z"),
                publishedAtPolicy: "latest",
            });
        });

        it("returns only the metrics of the scope and cohort asked for", async () => {
            const metric = (scope: string, cohort: string) => ({
                id: `tasks.total.${scope}.${cohort}`,
                scope,
                cohort,
            });
            const scopes = [{ id: "core" }, { id: "ns.hub-a" }];
            metricsService.getMetrics.mockResolvedValue({
                ...REPORT,
                scopes,
                metrics: [
                    metric("core", "all"),
                    metric("core", "y2026"),
                    metric("ns.hub-a", "all"),
                    metric("ns.hub-a", "y2026"),
                ],
            });

            const one = await get("?scope=ns.hub-a&cohort=y2026").expect(200);
            expect(one.body.metrics).toEqual([metric("ns.hub-a", "y2026")]);
            expect(one.body.scopes).toEqual(scopes);

            const byScope = await get("?scope=core").expect(200);
            expect(byScope.body.metrics).toEqual([
                metric("core", "all"),
                metric("core", "y2026"),
            ]);

            const byCohort = await get("?cohort=all").expect(200);
            expect(byCohort.body.metrics).toEqual([
                metric("core", "all"),
                metric("ns.hub-a", "all"),
            ]);

            const none = await get("?scope=ns.unknown").expect(200);
            expect(none.body.metrics).toEqual([]);
        });

        it.each([
            ["a scope that is not an id", "?scope=core%20x", "scope"],
            ["an operator object as scope", "?scope[$ne]=core", "scope"],
            ["a repeated cohort", "?cohort=all&cohort=y2026", "cohort"],
            ["a cut-off that is not a date", "?asOf=yesterday", "asOf"],
            ["a date without a time", "?asOf=2026-07-03", "asOf"],
            [
                "a date-time without an offset",
                "?asOf=2026-07-03T00:00:00",
                "asOf",
            ],
            ["a day that does not exist", "?asOf=2026-02-30T00:00:00Z", "asOf"],
            [
                "a repeated cut-off",
                "?asOf=2026-07-03T00:00:00Z&asOf=2026-07-04T00:00:00Z",
                "asOf",
            ],
            ["an operator object", "?asOf[$gt]=2026-07-03T00:00:00Z", "asOf"],
            [
                "an unknown policy",
                "?publishedAtPolicy=newest",
                "publishedAtPolicy",
            ],
        ])("answers 400 to %s", async (_name, query, path) => {
            const res = await get(query).expect(400);

            expect(res.body).toMatchObject({
                message: "Validation failed",
                target: "query",
                issues: [expect.objectContaining({ path })],
            });
            expect(metricsService.getMetrics).not.toHaveBeenCalled();
        });
    });

    describe("access", () => {
        it("is open to an admin of the main namespace", async () => {
            await get("", admin).expect(200);
            await get("", {
                _id: "s",
                role: { main: Roles.SuperAdmin },
            }).expect(200);
        });

        it("is open to a machine client with the integration role", async () => {
            await get("", {
                isM2M: true,
                clientId: "c",
                role: { main: Roles.Integration },
            }).expect(200);
        });

        it.each([
            ["a regular user", { main: Roles.Regular }],
            ["a fact-checker", { main: Roles.FactChecker }],
            ["a reviewer", { main: Roles.Reviewer }],
            // The answer covers every namespace, so one namespace's admin
            // is not enough.
            [
                "the admin of another namespace",
                { main: Roles.Regular, "partner-hub": Roles.Admin },
            ],
        ])("is closed to %s", async (_name, role) => {
            await get("", { _id: "u", role }).expect(401);

            expect(metricsService.getMetrics).not.toHaveBeenCalled();
        });

        it("is closed without a user", async () => {
            await get("", null).expect(403);

            expect(metricsService.getMetrics).not.toHaveBeenCalled();
        });
    });

    it("is not stored by shared caches", async () => {
        const res = await get().expect(200);

        expect(res.headers["cache-control"]).toBe("private, no-cache");
    });

    it("documents every parameter as optional", () => {
        const document = SwaggerModule.createDocument(
            app,
            new DocumentBuilder().build()
        );
        const parameters = document.paths[ROUTE].get.parameters as Array<{
            name: string;
            required: boolean;
        }>;

        expect(
            parameters
                .map(({ name, required }) => ({ name, required }))
                .sort((a, b) => a.name.localeCompare(b.name))
        ).toEqual([
            { name: "asOf", required: false },
            { name: "cohort", required: false },
            { name: "publishedAtPolicy", required: false },
            { name: "scope", required: false },
        ]);
    });
});
