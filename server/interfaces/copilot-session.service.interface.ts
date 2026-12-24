import type { CopilotSessionMessage } from "../copilot/mongo/schemas/copilot-session.schema";

/** Backend-neutral surface of the copilot-session service (foundation doc §4.1). */
export type ICopilotSessionService = {
    createSession(
        userId: string,
        claimReviewDataHash: string,
        context: object
    ): Promise<any>;
    getActiveSession(userId: string, claimReviewDataHash: string): Promise<any>;
    getSessionById(sessionId: string): Promise<any>;
    addMessage(sessionId: string, message: CopilotSessionMessage): Promise<any>;
    deactivateSession(sessionId: string): Promise<any>;
};
