import { Injectable } from "@nestjs/common";
import type { IDebateService } from "../../../../interfaces/debate.service.interface";
import { NotImplementedError } from "../../../../database/errors";

// Not ported yet: every method fails loudly with a 501 (foundation doc §1.5)
// so the application can boot on Postgres while the ports land.
@Injectable()
export class PostgresDebateService implements IDebateService {
    listAll(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "DebateService.listAll")
        );
    }

    create(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "DebateService.create")
        );
    }

    addSpeechToDebate(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "DebateService.addSpeechToDebate"
            )
        );
    }

    findAppendedExternalIds(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "DebateService.findAppendedExternalIds"
            )
        );
    }

    addDraftTurns(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "DebateService.addDraftTurns")
        );
    }

    listTranscriptTurns(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "DebateService.listTranscriptTurns"
            )
        );
    }

    getTranscriptTurns(..._args: any[]): Promise<any[]> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "DebateService.getTranscriptTurns"
            )
        );
    }

    replaceDraftTurn(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "DebateService.replaceDraftTurn"
            )
        );
    }

    reviewDraftTurns(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "DebateService.reviewDraftTurns"
            )
        );
    }

    updateDebateStatus(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "DebateService.updateDebateStatus"
            )
        );
    }
}
