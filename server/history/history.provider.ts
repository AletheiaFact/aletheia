import { Provider } from "@nestjs/common";
import type { IHistoryService } from "../interfaces/history.service.interface";
import { MongoHistoryService } from "./mongo/history.service";
import { PostgresHistoryService } from "./postgres/history.service";
import { createDbServiceProvider } from "../database/db-service.provider";

export const historyServiceProvider: Provider =
    createDbServiceProvider<IHistoryService>(
        "HistoryService",
        MongoHistoryService,
        PostgresHistoryService
    );
