import { Provider } from "@nestjs/common";
import type { IEditorService } from "../interfaces/editor.service.interface";
import { MongoEditorService } from "./mongo/editor.service";
import { PostgresEditorService } from "./postgres/editor.service";
import { createDbServiceProvider } from "../database/db-service.provider";

export const editorServiceProvider: Provider =
    createDbServiceProvider<IEditorService>(
        "EditorService",
        MongoEditorService,
        PostgresEditorService
    );
