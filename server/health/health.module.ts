import { Module, Provider } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { getConnectionToken } from "@nestjs/mongoose";
import { TerminusModule } from "@nestjs/terminus";
import { sql } from "drizzle-orm";
import { Connection, ConnectionStates } from "mongoose";
import dbConfig from "../config/db.config";
import type { DrizzleClient } from "../database/postgres/connection";
import { DRIZZLE } from "../database/postgres/postgres.provider";
import {
    DATABASE_PING,
    DatabaseHealthIndicator,
    IdentityHealthIndicator,
} from "./health.indicators";
import { LivenessController } from "./liveness.controller";
import { ReadinessController } from "./readiness.controller";
import { ReadinessService } from "./readiness.service";

export const pingMongo = async (connection: Connection): Promise<void> => {
    if (connection.readyState !== ConnectionStates.connected) {
        throw new Error("not connected");
    }
    await connection.db.command({ ping: 1 });
};

const databasePingProvider: Provider =
    dbConfig.type === "postgres"
        ? {
              provide: DATABASE_PING,
              useFactory: (db: DrizzleClient) => () =>
                  db.execute(sql`select 1`),
              inject: [DRIZZLE],
          }
        : {
              provide: DATABASE_PING,
              useFactory: (connection: Connection) => () =>
                  pingMongo(connection),
              inject: [getConnectionToken()],
          };

@Module({
    // DependencyProbe logs each change of state, so terminus' own logger, which
    // repeats the failure on every probe, stays off.
    imports: [ConfigModule, TerminusModule.forRoot({ logger: false })],
    controllers: [LivenessController, ReadinessController],
    providers: [
        databasePingProvider,
        DatabaseHealthIndicator,
        IdentityHealthIndicator,
        ReadinessService,
    ],
})
export class HealthModule {}
