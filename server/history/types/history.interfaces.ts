import type { M2M } from "../../entities/m2m.entity";
import type { EntityRef } from "../../interfaces/entity-ref.type";
import type { HistoryType, TargetModel } from "./history.enums";

interface HistoryParams {
    targetId: string;
    targetModel: TargetModel;
}

interface HistoryQuery {
    page?: number;
    pageSize?: number;
    order?: "asc" | "desc";
    type?: HistoryType[];
}
interface HistoryResponse {
    history: HistoryItem[];
    totalChanges: number;
    totalPages: number;
    page: number;
    pageSize: number;
}

/** Internal user id(s), an M2M client, a chatbot id, or nobody. */
type PerformedBy = EntityRef | EntityRef[] | M2M | null | undefined;

interface HistoryDetails {
    after: AfterAndBeforeType | null;
    before?: AfterAndBeforeType | null;
}
type AfterAndBeforeType = Record<string, any>;

/** What getHistoryParams builds and createHistory stores. */
interface HistoryEntry {
    targetId: EntityRef;
    targetModel: TargetModel;
    user: PerformedBy;
    type: HistoryType;
    details: HistoryDetails;
    date: Date;
}

/** A stored entry. `user` is `{ _id, name }` when it is a known user. */
interface HistoryItem extends Omit<HistoryEntry, "user"> {
    _id: EntityRef;
    user?: PerformedBy | { _id: EntityRef; name: string };
    createdAt?: Date;
    updatedAt?: Date;
}

interface IHideableContent {
    _id?: string;
    isHidden?: boolean;
    [key: string]: any;
}

export type {
    HistoryParams,
    HistoryQuery,
    HistoryResponse,
    HistoryEntry,
    HistoryItem,
    PerformedBy,
    AfterAndBeforeType,
    IHideableContent,
};
