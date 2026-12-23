import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { CopilotChatService } from "./copilot-chat.service";
import { CopilotChatController } from "./copilot-chat.controller";
import { AutomatedFactCheckingModule } from "../automated-fact-checking/automated-fact-checking.module";
import { EditorParseModule } from "../editor-parse/editor-parse.module";
import { AbilityModule } from "../auth/ability/ability.module";
import { ConfigModule } from "@nestjs/config";
import { CopilotSourceService } from "./copilot-source.service";
import {
    CopilotSession,
    CopilotSessionSchema,
} from "./mongo/schemas/copilot-session.schema";
import { SourceModule } from "../source/source.module";
import { copilotSessionServiceProvider } from "./copilot-session.provider";
import { MongoCopilotSessionService } from "./mongo/copilot-session.service";
import { PostgresCopilotSessionService } from "./postgres/copilot-session.service";
import dbConfig from "../config/db.config";

@Module({
    imports: [
        ...(dbConfig.type === "mongodb"
            ? [
                  MongooseModule.forFeature([
                      {
                          name: CopilotSession.name,
                          schema: CopilotSessionSchema,
                      },
                  ]),
              ]
            : []),
        AutomatedFactCheckingModule,
        EditorParseModule,
        AbilityModule,
        ConfigModule,
        SourceModule.register(),
    ],
    controllers: [CopilotChatController],
    providers: [
        CopilotChatService,
        copilotSessionServiceProvider,
        dbConfig.type === "postgres"
            ? PostgresCopilotSessionService
            : MongoCopilotSessionService,
        CopilotSourceService,
    ],
})
export class CopilotChatModule {}
