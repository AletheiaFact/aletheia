import { Injectable } from "@nestjs/common";
import type { IOrganizationService } from "../../interfaces/organization.service.interface";
import type { IOrganization } from "../../interfaces/organization.interface";
import { NotImplementedError } from "../../database/errors";

// Not ported yet: every method fails loudly with a 501 (foundation doc §1.5)
// so the application can boot on Postgres while the ports land.
@Injectable()
export class PostgresOrganizationService implements IOrganizationService {
    create(..._args: any[]): Promise<IOrganization> {
        return Promise.reject(
            new NotImplementedError("postgres", "OrganizationService.create")
        );
    }

    update(..._args: any[]): Promise<IOrganization> {
        return Promise.reject(
            new NotImplementedError("postgres", "OrganizationService.update")
        );
    }

    search(..._args: any[]): Promise<IOrganization[]> {
        return Promise.reject(
            new NotImplementedError("postgres", "OrganizationService.search")
        );
    }

    findExistingIds(..._args: any[]): Promise<string[]> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "OrganizationService.findExistingIds"
            )
        );
    }
}
