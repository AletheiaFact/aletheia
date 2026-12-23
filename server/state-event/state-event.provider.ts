import { Provider } from "@nestjs/common";
import type { IStateEventService } from "../interfaces/state-event.service.interface";
import { MongoStateEventService } from "./mongo/state-event.service";
import { PostgresStateEventService } from "./postgres/state-event.service";
import { createDbServiceProvider } from "../database/db-service.provider";

export const stateEventServiceProvider: Provider =
    createDbServiceProvider<IStateEventService>(
        "StateEventService",
        MongoStateEventService,
        PostgresStateEventService
    );
