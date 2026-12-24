import { Injectable } from "@nestjs/common";
import type { IChatBotStateService } from "../../interfaces/chat-bot-state.service.interface";
import { NotImplementedError } from "../../database/errors";

// Not ported yet: every method fails loudly with a 501 (foundation doc §1.5)
// so the application can boot on Postgres while the ports land.
@Injectable()
export class PostgresChatBotStateService implements IChatBotStateService {
    create(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "ChatBotStateService.create")
        );
    }

    updateSnapshot(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "ChatBotStateService.updateSnapshot"
            )
        );
    }

    getByDataHash(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "ChatBotStateService.getByDataHash"
            )
        );
    }
}
