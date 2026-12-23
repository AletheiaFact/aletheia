import type { INameSpaceService } from "../../interfaces/name-space.service.interface";
import type { MongoNameSpaceService } from "./mongo/name-space.service";
import type { PostgresNameSpaceService } from "./postgres/name-space.service";
import type { ExactlyImplements } from "../../interfaces/service-surface.type";

// Compile-time surface gate, enforced by yarn build-ts (see
// server/interfaces/service-surface.type.ts for the semantics).
export const _mongoExact: ExactlyImplements<
    MongoNameSpaceService,
    INameSpaceService
> = true;
export const _pgExact: ExactlyImplements<
    PostgresNameSpaceService,
    INameSpaceService
> = true;
