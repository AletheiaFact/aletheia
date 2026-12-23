import type { IStateEventService } from "../interfaces/state-event.service.interface";
import type { MongoStateEventService } from "./mongo/state-event.service";
import type { PostgresStateEventService } from "./postgres/state-event.service";
import type { ExactlyImplements } from "../interfaces/service-surface.type";

// Compile-time surface gate, enforced by yarn build-ts (see
// server/interfaces/service-surface.type.ts for the semantics).
export const _mongoExact: ExactlyImplements<
    MongoStateEventService,
    IStateEventService
> = true;
export const _pgExact: ExactlyImplements<
    PostgresStateEventService,
    IStateEventService
> = true;
