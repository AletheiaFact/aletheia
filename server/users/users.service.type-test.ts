import type { IUsersService } from "../interfaces/users.service.interface";
import type { MongoUsersService } from "./mongo/users.service";
import type { PostgresUsersService } from "./postgres/users.service";
import type { ExactlyImplements } from "../interfaces/service-surface.type";

// Compile-time surface gate, enforced by yarn build-ts (see
// server/interfaces/service-surface.type.ts for the semantics).
export const _mongoExact: ExactlyImplements<MongoUsersService, IUsersService> =
    true;
export const _pgExact: ExactlyImplements<PostgresUsersService, IUsersService> =
    true;
