import type { EntityRef } from "./entity-ref.type";
import type { TargetModel, HistoryType } from "../history/types/history.enums";
import type {
    PerformedBy,
    AfterAndBeforeType,
    HistoryEntry,
    HistoryItem,
    HistoryQuery,
    HistoryResponse,
    IHideableContent,
} from "../history/types/history.interfaces";

/** Backend-neutral surface of the history service (foundation doc §4.1). */
export type IHistoryService = {
    getHistoryParams(
        dataId: string,
        targetModel: TargetModel,
        performedBy: PerformedBy,
        type: HistoryType,
        latestChange: AfterAndBeforeType | null,
        previousChange?: AfterAndBeforeType | null
    ): HistoryEntry;
    /** `session` is the caller's transaction handle, in the backend's own type. */
    createHistory(data: HistoryEntry, session?: unknown): Promise<HistoryItem>;
    getHistoryForTarget(
        targetId: string,
        targetModel: TargetModel,
        query: HistoryQuery
    ): Promise<HistoryResponse>;
    scrubUserReferences(userId: EntityRef): Promise<{ modifiedCount: number }>;
    getDescriptionForHide(
        content: IHideableContent,
        target: TargetModel
    ): Promise<string>;
};
