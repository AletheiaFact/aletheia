import type { IEventsService } from "../interfaces/event.service.interface";
import type { MongoEventsService } from "./mongo/event.service";
import type { PostgresEventsService } from "./postgres/event.service";
import type { ExactlyImplements } from "../interfaces/service-surface.type";

// Compile-time surface gate, enforced by yarn build-ts (see
// server/interfaces/service-surface.type.ts for the semantics).
export const _mongoExact: ExactlyImplements<
    MongoEventsService,
    IEventsService
> = true;
export const _pgExact: ExactlyImplements<
    PostgresEventsService,
    IEventsService
> = true;
