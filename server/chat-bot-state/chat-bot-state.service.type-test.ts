import type { IChatBotStateService } from "../interfaces/chat-bot-state.service.interface";
import type { MongoChatBotStateService } from "./mongo/chat-bot-state.service";
import type { PostgresChatBotStateService } from "./postgres/chat-bot-state.service";
import type { ExactlyImplements } from "../interfaces/service-surface.type";

// Compile-time surface gate, enforced by yarn build-ts (see
// server/interfaces/service-surface.type.ts for the semantics).
export const _mongoExact: ExactlyImplements<
    MongoChatBotStateService,
    IChatBotStateService
> = true;
export const _pgExact: ExactlyImplements<
    PostgresChatBotStateService,
    IChatBotStateService
> = true;
