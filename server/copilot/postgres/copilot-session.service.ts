import { Injectable } from "@nestjs/common";
import type { ICopilotSessionService } from "../../interfaces/copilot-session.service.interface";
import { NotImplementedError } from "../../database/errors";

// Not ported yet: every method fails loudly with a 501 (foundation doc §1.5)
// so the application can boot on Postgres while the ports land.
@Injectable()
export class PostgresCopilotSessionService implements ICopilotSessionService {
    createSession(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "CopilotSessionService.createSession"
            )
        );
    }

    getActiveSession(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "CopilotSessionService.getActiveSession"
            )
        );
    }

    getSessionById(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "CopilotSessionService.getSessionById"
            )
        );
    }

    addMessage(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "CopilotSessionService.addMessage"
            )
        );
    }

    deactivateSession(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "CopilotSessionService.deactivateSession"
            )
        );
    }
}
