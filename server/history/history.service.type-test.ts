import type { IHistoryService } from "../interfaces/history.service.interface";
import type { MongoHistoryService } from "./mongo/history.service";
import type { PostgresHistoryService } from "./postgres/history.service";
import type { ExactlyImplements } from "../interfaces/service-surface.type";

// Compile-time surface gate, enforced by yarn build-ts (see
// server/interfaces/service-surface.type.ts for the semantics).
export const _mongoExact: ExactlyImplements<
    MongoHistoryService,
    IHistoryService
> = true;
export const _pgExact: ExactlyImplements<
    PostgresHistoryService,
    IHistoryService
> = true;
