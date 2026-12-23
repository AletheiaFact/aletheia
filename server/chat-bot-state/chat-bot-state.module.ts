import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import {
    ChatBotState,
    ChatBotStateSchema,
} from "./mongo/schemas/chat-bot-state.schema";
import { chatBotStateServiceProvider } from "./chat-bot-state.provider";
import { MongoChatBotStateService } from "./mongo/chat-bot-state.service";
import { PostgresChatBotStateService } from "./postgres/chat-bot-state.service";
import dbConfig from "../config/db.config";

const ChatBotStateModel = MongooseModule.forFeature([
    {
        name: ChatBotState.name,
        schema: ChatBotStateSchema,
    },
]);

@Module({
    imports: [...(dbConfig.type === "mongodb" ? [ChatBotStateModel] : [])],
    exports: ["ChatBotStateService"],
    providers: [
        chatBotStateServiceProvider,
        dbConfig.type === "postgres"
            ? PostgresChatBotStateService
            : MongoChatBotStateService,
    ],
})
export class ChatBotStateModule {}
