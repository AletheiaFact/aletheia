import { Provider } from "@nestjs/common";
import type { IDebateService } from "../../../interfaces/debate.service.interface";
import { MongoDebateService } from "./mongo/debate.service";
import { PostgresDebateService } from "./postgres/debate.service";
import { createDbServiceProvider } from "../../../database/db-service.provider";

export const debateServiceProvider: Provider =
    createDbServiceProvider<IDebateService>(
        "DebateService",
        MongoDebateService,
        PostgresDebateService
    );
