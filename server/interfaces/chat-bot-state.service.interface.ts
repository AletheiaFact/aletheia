import type { ChatBotMachineSnapshot } from "../chat-bot-state/mongo/schemas/chat-bot-state.schema";

/** Backend-neutral surface of the chat-bot-state service (foundation doc §4.1). */
export type IChatBotStateService = {
    create(snapshot: ChatBotMachineSnapshot, data_hash: string): Promise<any>;
    updateSnapshot(id: string, snapshot: ChatBotMachineSnapshot): Promise<any>;
    getByDataHash(data_hash: string): Promise<any>;
};
