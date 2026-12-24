import type { IAiTaskService } from "../interfaces/ai-task.service.interface";
import type { MongoAiTaskService } from "./mongo/ai-task.service";
import type { PostgresAiTaskService } from "./postgres/ai-task.service";
import type { ExactlyImplements } from "../interfaces/service-surface.type";

// Compile-time surface gate, enforced by yarn build-ts (see
// server/interfaces/service-surface.type.ts for the semantics).
export const _mongoExact: ExactlyImplements<
    MongoAiTaskService,
    IAiTaskService
> = true;
export const _pgExact: ExactlyImplements<
    PostgresAiTaskService,
    IAiTaskService
> = true;
