import type {
    ICongressReadService,
    ICongressService,
} from "../interfaces/congress.service.interface";
import type { ExactlyImplements } from "../interfaces/service-surface.type";
import type { MongoCongressReadService } from "./mongo/congress-read.service";
import type { MongoCongressService } from "./mongo/congress.service";
import type {
    PostgresCongressReadService,
    PostgresCongressService,
} from "./postgres/congress.service";

/** See server/interfaces/service-surface.type.ts for the gate semantics. */
export const _mongoExact: ExactlyImplements<
    MongoCongressService,
    ICongressService
> = true;
export const _pgExact: ExactlyImplements<
    PostgresCongressService,
    ICongressService
> = true;
export const _mongoReadExact: ExactlyImplements<
    MongoCongressReadService,
    ICongressReadService
> = true;
export const _pgReadExact: ExactlyImplements<
    PostgresCongressReadService,
    ICongressReadService
> = true;
