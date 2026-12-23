import type { IDebateService } from "../../../interfaces/debate.service.interface";
import type { MongoDebateService } from "./mongo/debate.service";
import type { PostgresDebateService } from "./postgres/debate.service";
import type { ExactlyImplements } from "../../../interfaces/service-surface.type";

// Compile-time surface gate, enforced by yarn build-ts (see
// server/interfaces/service-surface.type.ts for the semantics).
export const _mongoExact: ExactlyImplements<
    MongoDebateService,
    IDebateService
> = true;
export const _pgExact: ExactlyImplements<
    PostgresDebateService,
    IDebateService
> = true;
