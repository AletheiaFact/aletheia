import type { IEditorService } from "../interfaces/editor.service.interface";
import type { MongoEditorService } from "./mongo/editor.service";
import type { PostgresEditorService } from "./postgres/editor.service";
import type { ExactlyImplements } from "../interfaces/service-surface.type";

// Compile-time surface gate, enforced by yarn build-ts (see
// server/interfaces/service-surface.type.ts for the semantics).
export const _mongoExact: ExactlyImplements<
    MongoEditorService,
    IEditorService
> = true;
export const _pgExact: ExactlyImplements<
    PostgresEditorService,
    IEditorService
> = true;
