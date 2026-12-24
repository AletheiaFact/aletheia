import { Provider } from "@nestjs/common";
import type { IAiTaskService } from "../interfaces/ai-task.service.interface";
import { MongoAiTaskService } from "./mongo/ai-task.service";
import { PostgresAiTaskService } from "./postgres/ai-task.service";
import { createDbServiceProvider } from "../database/db-service.provider";

export const aiTaskServiceProvider: Provider =
    createDbServiceProvider<IAiTaskService>(
        "AiTaskService",
        MongoAiTaskService,
        PostgresAiTaskService
    );
