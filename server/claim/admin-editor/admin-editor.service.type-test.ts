import type { IAdminEditorService } from "../../interfaces/admin-editor.service.interface";
import type { MongoAdminEditorService } from "./mongo/admin-editor.service";
import type { PostgresAdminEditorService } from "./postgres/admin-editor.service";
import type { ExactlyImplements } from "../../interfaces/service-surface.type";

// Compile-time surface gate, enforced by yarn build-ts (see
// server/interfaces/service-surface.type.ts for the semantics).
export const _mongoExact: ExactlyImplements<
    MongoAdminEditorService,
    IAdminEditorService
> = true;
export const _pgExact: ExactlyImplements<
    PostgresAdminEditorService,
    IAdminEditorService
> = true;
