import { Provider } from "@nestjs/common";
import type { IEventsService } from "../interfaces/event.service.interface";
import { MongoEventsService } from "./mongo/event.service";
import { PostgresEventsService } from "./postgres/event.service";
import { createDbServiceProvider } from "../database/db-service.provider";

export const eventsServiceProvider: Provider =
    createDbServiceProvider<IEventsService>(
        "EventsService",
        MongoEventsService,
        PostgresEventsService
    );
