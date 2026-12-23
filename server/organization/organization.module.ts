import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { AbilityModule } from "../auth/ability/ability.module";
import { ImageModule } from "../claim/types/image/image.module";
import { FeatureFlagModule } from "../feature-flag/feature-flag.module";
import { MongoOrganizationService } from "./mongo/organization.service";
import {
    Organization,
    OrganizationSchema,
} from "./mongo/schemas/organization.schema";
import { organizationServiceProvider } from "./organization.provider";
import { PostgresOrganizationService } from "./postgres/organization.service";
import dbConfig from "../config/db.config";
import { OrganizationController } from "./organization.controller";

const OrganizationModel = MongooseModule.forFeature([
    { name: Organization.name, schema: OrganizationSchema },
]);

@Module({
    imports: [
        ...(dbConfig.type === "mongodb" ? [OrganizationModel] : []),
        ImageModule,
        AbilityModule,
        FeatureFlagModule,
    ],
    controllers: [OrganizationController],
    providers: [
        organizationServiceProvider,
        dbConfig.type === "postgres"
            ? PostgresOrganizationService
            : MongoOrganizationService,
    ],
    exports: ["OrganizationService"],
})
export class OrganizationModule {}
