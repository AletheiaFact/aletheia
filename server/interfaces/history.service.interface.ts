import type { EntityRef } from "./entity-ref.type";
import type {
    TargetModel,
    HistoryType,
} from "../history/mongo/schemas/history.schema";
import type {
    PerformedBy,
    AfterAndBeforeType,
    HistoryQuery,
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
    ): any;
    createHistory(data: any, session?: unknown): Promise<any>;
    getHistoryForTarget(
        targetId: string,
        targetModel: TargetModel,
        query: HistoryQuery
    ): Promise<any>;
    scrubUserReferences(userId: EntityRef): Promise<any>;
    getDescriptionForHide(
        content: IHideableContent,
        target: TargetModel
    ): Promise<any>;
};
