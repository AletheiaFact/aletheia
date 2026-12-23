import type { EntityRef } from "./entity-ref.type";
import type {
    DebateTranscriptTurn,
    TranscriptTurnStatus,
} from "../claim/types/debate/mongo/schemas/debate.schema";

/** Backend-neutral surface of the debate service (foundation doc §4.1). */
export type IDebateService = {
    listAll(
        page: number,
        pageSize: number,
        order: string,
        query: Record<string, any>
    ): Promise<any>;
    create(claim: Record<string, any>, claimRevisionId: any): Promise<any>;
    addSpeechToDebate(debateId: string, speechId: any): Promise<any>;
    findAppendedExternalIds(
        debateId: string,
        externalIds: string[]
    ): Promise<any>;
    addDraftTurns(
        debateId: string,
        turns: Omit<DebateTranscriptTurn, "status" | "createdAt">[],
        isLive?: boolean
    ): Promise<any>;
    listTranscriptTurns(
        debateId: string,
        status?: TranscriptTurnStatus
    ): Promise<any>;
    getTranscriptTurns(debateId: string): Promise<any[]>;
    replaceDraftTurn(
        debateId: string,
        turnId: string,
        previousSpeechId: EntityRef,
        replacement: {
            speech: EntityRef;
            text: string;
            personality: EntityRef;
        }
    ): Promise<any>;
    reviewDraftTurns(
        debateId: string,
        turnIds: string[],
        status: TranscriptTurnStatus.Approved | TranscriptTurnStatus.Rejected
    ): Promise<any>;
    updateDebateStatus(debateId: string, isLive: boolean): Promise<any>;
};
