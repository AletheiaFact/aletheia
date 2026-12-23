import type { IOrganizationService } from "../interfaces/organization.service.interface";
import { Provider } from "@nestjs/common";
import { MongoOrganizationService } from "./mongo/organization.service";
import { PostgresOrganizationService } from "./postgres/organization.service";
import { createDbServiceProvider } from "../database/db-service.provider";

export const organizationServiceProvider: Provider =
    createDbServiceProvider<IOrganizationService>(
        "OrganizationService",
        MongoOrganizationService,
        PostgresOrganizationService
    );
