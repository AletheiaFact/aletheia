import { Provider } from "@nestjs/common";
import type { INameSpaceService } from "../../interfaces/name-space.service.interface";
import { MongoNameSpaceService } from "./mongo/name-space.service";
import { PostgresNameSpaceService } from "./postgres/name-space.service";
import { createDbServiceProvider } from "../../database/db-service.provider";

export const nameSpaceServiceProvider: Provider =
    createDbServiceProvider<INameSpaceService>(
        "NameSpaceService",
        MongoNameSpaceService,
        PostgresNameSpaceService
    );
