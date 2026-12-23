import { HistoryType } from "../types/history.enums";
import type {
    HistoryItem,
    HistoryQuery,
    IHideableContent,
} from "../types/history.interfaces";

/**
 * Backend-agnostic history rules, shared by the Mongo and Postgres
 * implementations (docs/postgres-migration-foundation.md, D2). Pure functions
 * only: no `this`, no DI, no driver or schema imports.
 */

/** Zero-based page, page size (default 10) and sort direction of a listing. */
export function historyPagination(query: HistoryQuery) {
    return {
        page: Math.max(Number(query.page) || 0, 0),
        pageSize: Math.max(Number(query.pageSize) || 10, 1),
        descending: query.order === "desc",
    };
}

export const canHaveHideDescription = (
    content: IHideableContent
): content is IHideableContent & { _id: string } =>
    Boolean(content?._id && content?.isHidden);

/** The last hide entry holds the reason the content was hidden. */
export const LATEST_HIDE_QUERY: HistoryQuery = {
    page: 0,
    pageSize: 1,
    order: "desc",
    type: [HistoryType.Hide],
};

export function hideDescription(history: HistoryItem[]): string {
    return history[0]?.details?.after?.description || "";
}

/** The audit entry of a hide or unhide: only a hide carries a reason. */
export function visibilityChange(isHidden: boolean, description?: string) {
    return {
        type: isHidden ? HistoryType.Hide : HistoryType.Unhide,
        after: isHidden ? { isHidden, description } : { isHidden },
        before: { isHidden: !isHidden },
    };
}
