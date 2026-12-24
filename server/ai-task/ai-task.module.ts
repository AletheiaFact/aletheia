import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { ConfigModule } from "@nestjs/config";
import { AiTaskName, AiTaskSchema } from "./mongo/schemas/ai-task.schema";
import { AiTaskController } from "./ai-task.controller";
import { CallbackDispatcherModule } from "../callback-dispatcher/callback-dispatcher.module";
import { AbilityModule } from "../auth/ability/ability.module";
import { aiTaskServiceProvider } from "./ai-task.provider";
import { MongoAiTaskService } from "./mongo/ai-task.service";
import { PostgresAiTaskService } from "./postgres/ai-task.service";
import dbConfig from "../config/db.config";

@Module({
    imports: [
        ...(dbConfig.type === "mongodb"
            ? [
                  MongooseModule.forFeature([
                      { name: AiTaskName, schema: AiTaskSchema },
                  ]),
              ]
            : []),
        CallbackDispatcherModule,
        AbilityModule,
        ConfigModule,
    ],
    providers: [
        aiTaskServiceProvider,
        dbConfig.type === "postgres"
            ? PostgresAiTaskService
            : MongoAiTaskService,
    ],
    controllers: [AiTaskController],
    exports: ["AiTaskService"],
})
export class AiTaskModule {}
