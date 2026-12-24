import type { IOrganizationService } from "../interfaces/organization.service.interface";
import type { MongoOrganizationService } from "./mongo/organization.service";
import type { PostgresOrganizationService } from "./postgres/organization.service";
import type { ExactlyImplements } from "../interfaces/service-surface.type";

/**
 * Compile-time check that each implementation's PUBLIC surface matches
 * IOrganizationService exactly (enforced by yarn build-ts). See
 * server/interfaces/service-surface.type.ts for the gate semantics.
 */

// These constants must be `true` — TypeScript will complain otherwise.
export const _mongoExact: ExactlyImplements<
    MongoOrganizationService,
    IOrganizationService
> = true;
export const _pgExact: ExactlyImplements<
    PostgresOrganizationService,
    IOrganizationService
> = true;
