import type {
    AfterAndBeforeType,
    HistoryItem,
} from "./types/history.interfaces";

const SHOWN_FIELDS = ["title", "name"];

const pickShown = (snapshot?: AfterAndBeforeType | null) =>
    snapshot &&
    Object.fromEntries(
        SHOWN_FIELDS.filter((field) => snapshot[field] !== undefined).map(
            (field) => [field, snapshot[field]]
        )
    );

/**
 * A history entry as the history page lists it: who did what and when. The
 * stored snapshots of the record are reduced to its title or name.
 */
export function toResponseHistoryItem(item: HistoryItem): HistoryItem {
    if (!item.details) return item;
    const { before, after } = item.details;
    return {
        ...item,
        details: {
            ...(before !== undefined && { before: pickShown(before) }),
            after: pickShown(after) ?? null,
        },
    };
}
