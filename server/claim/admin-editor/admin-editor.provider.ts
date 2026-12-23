import { Provider } from "@nestjs/common";
import type { IAdminEditorService } from "../../interfaces/admin-editor.service.interface";
import { MongoAdminEditorService } from "./mongo/admin-editor.service";
import { PostgresAdminEditorService } from "./postgres/admin-editor.service";
import { createDbServiceProvider } from "../../database/db-service.provider";

export const adminEditorServiceProvider: Provider =
    createDbServiceProvider<IAdminEditorService>(
        "AdminEditorService",
        MongoAdminEditorService,
        PostgresAdminEditorService
    );
