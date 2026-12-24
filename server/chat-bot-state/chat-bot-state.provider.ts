import { Provider } from "@nestjs/common";
import type { IChatBotStateService } from "../interfaces/chat-bot-state.service.interface";
import { MongoChatBotStateService } from "./mongo/chat-bot-state.service";
import { PostgresChatBotStateService } from "./postgres/chat-bot-state.service";
import { createDbServiceProvider } from "../database/db-service.provider";

export const chatBotStateServiceProvider: Provider =
    createDbServiceProvider<IChatBotStateService>(
        "ChatBotStateService",
        MongoChatBotStateService,
        PostgresChatBotStateService
    );
