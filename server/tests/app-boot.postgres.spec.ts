import { INestApplication } from "@nestjs/common";
import { ModulesContainer } from "@nestjs/core";
import { getConnectionToken } from "@nestjs/mongoose";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "../app.module";
import { DRIZZLE } from "../database/postgres/postgres.provider";
import { AllExceptionsFilter } from "../filters/http-exception.filter";
import { getTestDrizzle } from "./postgres-setup";
import { TestConfigOptions } from "./utils/TestConfigOptions";

/**
 * Boot smoke test (foundation doc D4.3): the whole AppModule compiles and
 * starts under DB_TYPE=postgres without a Mongoose connection anywhere in the
 * module graph. Catches a controller or service that still injects a model.
 */
describe.skipIf(process.env.DB_TYPE !== "postgres")(
    "AppModule on Postgres",
    () => {
        let app: INestApplication;

        beforeAll(async () => {
            const moduleFixture = await Test.createTestingModule({
                imports: [
                    AppModule.register({
                        ...TestConfigOptions.config,
                        mcp: { enabled: true },
                        db: {
                            type: "postgres",
                            // Never dialled: DRIZZLE is overridden below and
                            // pg connects on the first query only.
                            postgres: {
                                connection_uri: "postgres://127.0.0.1:1/unused",
                                pool_size: 1,
                                fuzzy_threshold: 0.3,
                            },
                        },
                    }),
                ],
            })
                .overrideProvider(DRIZZLE)
                .useValue(await getTestDrizzle())
                .compile();
            app = moduleFixture.createNestApplication();
            app.useGlobalFilters(new AllExceptionsFilter());
            await app.init();
        }, 60000);

        afterAll(async () => {
            await app?.close();
        });

        it("has no Mongoose connection in the module graph", () => {
            const tokens = Array.from(app.get(ModulesContainer).values()).map(
                (module) => Array.from(module.providers.keys())
            );
            const mongoTokens = tokens
                .flat()
                .filter(
                    (token) =>
                        token === getConnectionToken() ||
                        /Model$/.test(String(token))
                );
            expect(mongoTokens).toEqual([]);
        });

        it("serves requests", async () => {
            await request(app.getHttpServer()).get("/api/health").expect(200);
        });
    }
);
