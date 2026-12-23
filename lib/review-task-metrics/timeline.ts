/**
 * INST-2 (#2492): a review task's typed `stateHistory[]`, rebuilt from its
 * rows in the `histories` collection.
 *
 * The one rule that matters: a row's `type` is NOT the state. The writer
 * (ReviewTaskEffectsService.recordHistory) sets `type` to the top-level key
 * of a compound value and to "published" for every plain-string value, so
 * `reported`, `cross-checking`, `submitted` and `rejected` rows all carry
 * `type: "published"`. The state is `details.after.value` (and the state it
 * left is `details.before.value`). RECORD_SHAPES below lists every shape.
 */
import {
    isRecord,
    objectIdTimeMs,
    parseMachineValue,
    ParsedMachineValue,
    toEpochMs,
    toIdList,
    toIdString,
    toIso,
} from "./normalize";
import type { HistoryRowInput, ReviewTaskInput } from "./types";

/** Every state the workflow has had since histories began (2022-08-02). */
export const KNOWN_STATES = [
    "unassigned",
    "assigned",
    // Full-review step between assigned and reported, 2022-10-25 → 2023-09-21.
    "summarized",
    "reported",
    "selectCrossChecker",
    "cross-checking",
    "addCommentCrossChecking",
    "selectReviewer",
    "submitted",
    "rejected",
    "published",
    // Verification-request tasks (reportModel "Request").
    "assignedRequest",
    "rejectedRequest",
] as const;

export type ReviewTaskStateName = typeof KNOWN_STATES[number];

/** States a task does not leave on its own; a task in one is not backlog. */
export const CLOSED_STATES: readonly string[] = [
    "published",
    "rejectedRequest",
];

/** `targetModel` of review-task rows: renamed on 2024-06-18. */
export const REVIEW_TASK_TARGET_MODELS: readonly string[] = [
    "ReviewTask",
    "ClaimReviewTask",
];

export const RECORD_SHAPES = {
    "create.compound":
        'first row of a task, no `before`; value is `{ assigned: "undraft" | "draft" }`',
    "create.plain":
        "first row of a task, no `before`; value is a plain string (e.g. `assignedRequest`)",
    "transition.compound":
        "state change into a compound state (`assigned`, or legacy `reported` / `summarized`)",
    "transition.plain":
        "state change into a plain-string state; `type` is `published` whatever the state",
    "draft.save":
        "same state on both sides, sub-state `draft`: a draft save, not a transition",
    "update.sameState":
        "same state on both sides, no draft sub-state: a save that changed data only",
    "inferred.initial":
        "no row: the state a task was created in, read from its first row's `before`",
} as const;

export type RecordShape = keyof typeof RECORD_SHAPES;

export const ROW_FLAGS = {
    legacyTargetModel: "`targetModel` is `ClaimReviewTask` (before 2024-06-18)",
    legacyState:
        "a state that no longer exists: `summarized`, or compound `reported`",
    plainAssigned:
        "`assigned` stored as a plain string (MCP start / draft auto-create, before 2026-10-21)",
    typeFallback:
        "`type` is `published` but the state is not: the writer's default for plain values",
    typeUpdate:
        "`type` is `update`: the writer's default for 13 minutes on 2022-08-02",
    typeUnexpected: "`type` is not one the writer can produce for this value",
    dateFromCreatedAt: "`date` missing or unreadable; `createdAt` used",
    dateFromObjectId:
        "`date` and `createdAt` missing; the row id's timestamp used",
    userNull: "`user` is null (anonymised on account deletion, or never set)",
    userString: "`user` is a hex string (before the 2026-01-17 migration)",
    userM2M: "`user` is a machine-to-machine client object or legacy client id",
    userObject: "`user` is an embedded document; only its `_id` is read",
    userArray: "`user` is an array of ids; read only when it holds exactly one",
    userUnreadable: "`user` has a shape nothing writes; the actor is unknown",
    chainGap:
        "the row's `before` state is not the state the previous row left the task in",
    fromInferred:
        "no `before` on a row that is not the first; previous state used",
    reassigned: "the assignees differ between `before` and `after`",
} as const;

export type RowFlag = keyof typeof ROW_FLAGS;

export const REJECT_REASONS = {
    "after-missing": "`details.after` is missing or not an object",
    "after-value-unreadable":
        "`details.after.value` is not a string or a one-key object",
    "after-state-unknown":
        "`details.after.value` names a state the workflow never had",
    "before-value-unreadable":
        "`details.before` is present but its `value` is unreadable",
    "before-state-unknown":
        "`details.before.value` names a state the workflow never had",
    "no-timestamp": "none of `date`, `createdAt` or the row id gives a time",
} as const;

export type RejectReason = keyof typeof REJECT_REASONS;

export const TASK_FLAGS = {
    noHistory: "the task has no usable history row at or before the cut-off",
    historyStartsMidLife:
        "the first row has a `before`: the task existed before its first recorded step",
    initialStateNotInferred:
        "the first row has a `before` but the task's creation time is unknown or later",
    chainGap: "at least one step is missing between two recorded rows",
    unrecognisedRows: "at least one row has a shape that is not understood",
    duplicateRows:
        "at least one row repeats the previous one within the duplicate window",
    documentStateMismatch:
        "the task document's state differs from the last recorded row: an unrecorded change",
    publishedTransitionUnrecorded:
        "the task is `published` but no row records the transition to it",
    stateAssumedFromDocument:
        "no row at or before the cut-off; the document's later state is assumed",
    stateUnknownAtCutOff: "the state at the cut-off cannot be derived",
} as const;

export type TaskFlag = keyof typeof TASK_FLAGS;

/** The actor's part in the task at that row, read from the row itself. */
export type ActorRole =
    | "assignee"
    | "crossChecker"
    | "reviewer"
    | "integration"
    | "other";

export type TimelineEventKind =
    | "creation"
    | "transition"
    | "draftSave"
    | "sameStateUpdate"
    | "inferredInitial";

export interface TimelineEvent {
    historyId: string | null;
    kind: TimelineEventKind;
    from: string | null;
    to: string;
    toSubstate: string | null;
    at: string;
    atMs: number;
    /**
     * The raw user id (hex), or `m2m:<clientId>`. Personal data: never copy
     * it into a metrics record; task-metrics.ts replaces it with a token.
     */
    byUserId: string | null;
    /**
     * Workflow role, when derivable. The platform role (admin, reviewer…) at
     * the time of the row is not recorded anywhere and is not derivable.
     */
    byRole: ActorRole | null;
    shape: RecordShape;
    flags: RowFlag[];
    chainGap: boolean;
}

/** A state change: the `stateHistory[]` entry INST-2 asks for. */
export type StateHistoryEntry = TimelineEvent & {
    kind: "creation" | "transition" | "inferredInitial";
};

export interface RejectedRow {
    historyId: string | null;
    /** When the row was written, if that much of it is readable. */
    atMs: number | null;
    reason: RejectReason;
    detail: string;
}

export interface StateAtCutOff {
    state: string | null;
    substate: string | null;
    source: "history" | "document" | "nextRowBefore" | "unknown";
}

export interface TimelineResult {
    stateHistory: StateHistoryEntry[];
    /** Every accepted row in order, draft saves and data-only saves included. */
    events: TimelineEvent[];
    rejected: RejectedRow[];
    duplicateRows: number;
    rowsAfterCutOff: number;
    stateAtCutOff: StateAtCutOff;
    assigneeIds: string[];
    crossCheckerId: string | null;
    reviewerId: string | null;
    taskCreatedAtMs: number | null;
    flags: TaskFlag[];
}

export interface TimelineOptions {
    /** Ignore everything after this instant. Default: no cut-off. */
    asOfMs?: number;
    /**
     * When the task document was read (the export date). With a cut-off
     * earlier than this, the document's state is later than the cut-off and
     * is only used when no row says otherwise.
     */
    snapshotAtMs?: number;
    /** Two identical consecutive steps closer than this are one. Default 2000. */
    duplicateWindowMs?: number;
}

interface ParsedRow {
    historyId: string | null;
    atMs: number;
    before: ParsedMachineValue | null;
    after: ParsedMachineValue;
    byUserId: string | null;
    byRole: ActorRole | null;
    reassigned: boolean;
    flags: RowFlag[];
    assigneeIds: string[] | null;
    crossCheckerId: string | null;
    reviewerId: string | null;
}

const isKnownState = (state: string) =>
    (KNOWN_STATES as readonly string[]).includes(state);

const sameMembers = (left: string[], right: string[]) =>
    left.length === right.length && left.every((id) => right.includes(id));

function readActor(user: unknown, flags: RowFlag[]): string | null {
    if (user === null || user === undefined) {
        flags.push("userNull");
        return null;
    }
    if (typeof user === "string") {
        const id = toIdString(user);
        if (id) {
            flags.push("userString");
            return id;
        }
        // Chatbot client ids were stored as bare strings before 2026-01-24.
        flags.push(user.length > 0 ? "userM2M" : "userUnreadable");
        return user.length > 0 ? `m2m:${user}` : null;
    }
    if (Array.isArray(user)) {
        flags.push("userArray");
        const ids = toIdList(user);
        return ids.length === 1 ? ids[0] : null;
    }
    if (isRecord(user)) {
        if (user.isM2M === true && typeof user.clientId === "string") {
            flags.push("userM2M");
            return `m2m:${user.clientId}`;
        }
        const id = toIdString(user);
        if (id) {
            if (
                user.$oid === undefined &&
                typeof user.toHexString !== "function"
            ) {
                flags.push("userObject");
            }
            return id;
        }
    }
    flags.push("userUnreadable");
    return null;
}

function readRole(
    actor: string | null,
    side: Record<string, unknown>
): ActorRole | null {
    if (actor === null) {
        return null;
    }
    if (actor.startsWith("m2m:")) {
        return "integration";
    }
    if (toIdString(side.reviewerId) === actor) {
        return "reviewer";
    }
    if (toIdString(side.crossCheckerId) === actor) {
        return "crossChecker";
    }
    if (toIdList(side.usersId).includes(actor)) {
        return "assignee";
    }
    return "other";
}

function readSide(
    side: unknown,
    which: "after" | "before"
): ParsedMachineValue | RejectedRow["reason"] {
    if (!isRecord(side)) {
        return which === "after" ? "after-missing" : "before-value-unreadable";
    }
    const parsed = parseMachineValue(side.value);
    if (!parsed) {
        return `${which}-value-unreadable`;
    }
    if (!isKnownState(parsed.state)) {
        return `${which}-state-unknown`;
    }
    return parsed;
}

const describe = (value: unknown) => {
    const text = JSON.stringify(value);
    return text === undefined ? "undefined" : text.slice(0, 120);
};

function typeFlags(type: unknown, after: ParsedMachineValue): RowFlag[] {
    // What recordHistory writes: "draft" for `{ x: "draft" }`, the key for
    // any other compound value, "published" (once "update") for a string.
    const expected =
        after.form === "plain"
            ? "published"
            : after.substate === "draft"
            ? "draft"
            : after.state;
    if (type === "update" && after.form === "plain") {
        return ["typeUpdate"];
    }
    if (type !== expected) {
        return ["typeUnexpected"];
    }
    return type === "published" && after.state !== "published"
        ? ["typeFallback"]
        : [];
}

function parseRow(row: HistoryRowInput): ParsedRow | RejectedRow {
    const historyId = toIdString(row._id);
    const flags: RowFlag[] = [];
    let atMs = toEpochMs(row.date);
    if (atMs === null) {
        const createdAtMs = toEpochMs(row.createdAt);
        atMs = createdAtMs ?? objectIdTimeMs(historyId);
        flags.push(
            createdAtMs === null ? "dateFromObjectId" : "dateFromCreatedAt"
        );
    }
    const reject = (reason: RejectReason, detail: unknown): RejectedRow => ({
        historyId,
        atMs,
        reason,
        detail: describe(detail),
    });
    if (atMs === null) {
        return reject("no-timestamp", row.date);
    }
    const details = isRecord(row.details) ? row.details : {};
    const after = readSide(details.after, "after");
    if (typeof after === "string") {
        return reject(
            after,
            isRecord(details.after) ? details.after.value : details.after
        );
    }
    let before: ParsedMachineValue | null = null;
    if (details.before !== null && details.before !== undefined) {
        const parsedBefore = readSide(details.before, "before");
        if (typeof parsedBefore === "string") {
            return reject(
                parsedBefore,
                isRecord(details.before) ? details.before.value : details.before
            );
        }
        before = parsedBefore;
    }

    if (row.targetModel === "ClaimReviewTask") {
        flags.push("legacyTargetModel");
    }
    if (
        after.state === "summarized" ||
        (after.state === "reported" && after.form === "compound")
    ) {
        flags.push("legacyState");
    }
    if (after.state === "assigned" && after.form === "plain") {
        flags.push("plainAssigned");
    }
    flags.push(...typeFlags(row.type, after));

    const afterSide = details.after as Record<string, unknown>;
    const beforeSide = isRecord(details.before) ? details.before : null;
    const byUserId = readActor(row.user, flags);
    const assigneeIds =
        afterSide.usersId === undefined ? null : toIdList(afterSide.usersId);
    const reassigned =
        assigneeIds !== null &&
        beforeSide !== null &&
        beforeSide.usersId !== undefined &&
        !sameMembers(assigneeIds, toIdList(beforeSide.usersId));
    if (reassigned) {
        flags.push("reassigned");
    }

    return {
        historyId,
        atMs,
        before,
        after,
        byUserId,
        byRole: readRole(byUserId, afterSide),
        reassigned,
        flags,
        assigneeIds,
        crossCheckerId: toIdString(afterSide.crossCheckerId),
        reviewerId: toIdString(afterSide.reviewerId),
    };
}

/**
 * Order by time. Rows written in the same millisecond are ordered so each
 * one starts from the state the previous one ended in, then by id.
 */
function orderRows(rows: ParsedRow[]): ParsedRow[] {
    const sorted = [...rows].sort(
        (a, b) =>
            a.atMs - b.atMs ||
            (a.historyId ?? "").localeCompare(b.historyId ?? "")
    );
    const ordered: ParsedRow[] = [];
    let index = 0;
    while (index < sorted.length) {
        let end = index + 1;
        while (end < sorted.length && sorted[end].atMs === sorted[index].atMs) {
            end++;
        }
        const group = sorted.slice(index, end);
        while (group.length > 0) {
            const current = ordered.length
                ? ordered[ordered.length - 1].after.state
                : null;
            const next = group.findIndex(
                (row) => (row.before?.state ?? null) === current
            );
            ordered.push(...group.splice(next === -1 ? 0 : next, 1));
        }
        index = end;
    }
    return ordered;
}

function toEvent(
    row: ParsedRow,
    previous: TimelineEvent | null
): TimelineEvent {
    const flags = [...row.flags];
    let from = row.before?.state ?? null;
    if (from === null && previous) {
        from = previous.to;
        flags.push("fromInferred");
    }
    const chainGap = previous !== null && from !== previous.to;
    if (chainGap) {
        flags.push("chainGap");
    }
    let kind: TimelineEventKind;
    if (from === null) {
        kind = "creation";
    } else if (from !== row.after.state) {
        kind = "transition";
    } else {
        kind = row.after.substate === "draft" ? "draftSave" : "sameStateUpdate";
    }
    const shapes: Record<TimelineEventKind, RecordShape> = {
        creation:
            row.after.form === "compound" ? "create.compound" : "create.plain",
        transition:
            row.after.form === "compound"
                ? "transition.compound"
                : "transition.plain",
        draftSave: "draft.save",
        sameStateUpdate: "update.sameState",
        inferredInitial: "inferred.initial",
    };
    return {
        historyId: row.historyId,
        kind,
        from,
        to: row.after.state,
        toSubstate: row.after.substate,
        at: toIso(row.atMs),
        atMs: row.atMs,
        byUserId: row.byUserId,
        byRole: row.byRole,
        shape: shapes[kind],
        flags,
        chainGap,
    };
}

const isStateChange = (event: TimelineEvent): event is StateHistoryEntry =>
    event.kind === "creation" ||
    event.kind === "transition" ||
    event.kind === "inferredInitial";

/** When the task document was created: `createdAt`, else its id's timestamp. */
export function taskCreatedAtMs(task: ReviewTaskInput): number | null {
    return toEpochMs(task.createdAt) ?? objectIdTimeMs(toIdString(task._id));
}

export function reconstructTimeline(
    task: ReviewTaskInput,
    historyRows: HistoryRowInput[],
    options: TimelineOptions = {}
): TimelineResult {
    const { asOfMs, snapshotAtMs, duplicateWindowMs = 2000 } = options;
    const flags = new Set<TaskFlag>();
    const rejected: RejectedRow[] = [];
    const parsed: ParsedRow[] = [];
    let rejectedAfterCutOff = 0;
    for (const row of historyRows) {
        const result = parseRow(row);
        if (!("reason" in result)) {
            parsed.push(result);
        } else if (
            asOfMs !== undefined &&
            result.atMs !== null &&
            result.atMs > asOfMs
        ) {
            rejectedAfterCutOff++;
        } else {
            rejected.push(result);
        }
    }
    if (rejected.length > 0) {
        flags.add("unrecognisedRows");
    }

    const ordered = orderRows(parsed);
    const inScope =
        asOfMs === undefined
            ? ordered
            : ordered.filter((row) => row.atMs <= asOfMs);
    const later = ordered.slice(inScope.length);

    const events: TimelineEvent[] = [];
    let duplicateRows = 0;
    for (const row of inScope) {
        const previous = events.length ? events[events.length - 1] : null;
        const event = toEvent(row, previous);
        const repeatsPrevious =
            previous !== null &&
            isStateChange(previous) &&
            previous.to === event.to &&
            (row.before?.state ?? null) === previous.from &&
            event.atMs - previous.atMs <= duplicateWindowMs;
        if (repeatsPrevious) {
            duplicateRows++;
            continue;
        }
        events.push(event);
    }
    if (duplicateRows > 0) {
        flags.add("duplicateRows");
    }
    if (events.some((event) => event.chainGap)) {
        flags.add("chainGap");
    }

    const createdAtMs = taskCreatedAtMs(task);
    const first = events[0];
    if (first && first.from !== null) {
        flags.add("historyStartsMidLife");
        if (createdAtMs !== null && createdAtMs <= first.atMs) {
            events.unshift({
                historyId: null,
                kind: "inferredInitial",
                from: null,
                to: first.from,
                toSubstate: null,
                at: toIso(createdAtMs),
                atMs: createdAtMs,
                byUserId: null,
                byRole: null,
                shape: "inferred.initial",
                flags: [],
                chainGap: false,
            });
        } else {
            flags.add("initialStateNotInferred");
        }
    }

    const document = parseMachineValue(task.machine?.value);
    const documentState =
        document && isKnownState(document.state)
            ? { state: document.state, substate: document.substate }
            : null;
    const documentIsCurrent =
        asOfMs === undefined ||
        (snapshotAtMs !== undefined && asOfMs >= snapshotAtMs);
    const last = events.length ? events[events.length - 1] : null;
    let stateAtCutOff: StateAtCutOff;

    if (last) {
        stateAtCutOff = {
            state: last.to,
            substate: last.toSubstate,
            source: "history",
        };
        if (
            later.length === 0 &&
            documentState &&
            documentState.state !== last.to
        ) {
            flags.add("documentStateMismatch");
            if (documentIsCurrent) {
                stateAtCutOff = { ...documentState, source: "document" };
            }
        }
    } else {
        flags.add("noHistory");
        const next = later[0];
        if (next?.before) {
            stateAtCutOff = {
                state: next.before.state,
                substate: next.before.substate,
                source: "nextRowBefore",
            };
        } else if (!next && documentState) {
            stateAtCutOff = { ...documentState, source: "document" };
            if (!documentIsCurrent) {
                flags.add("stateAssumedFromDocument");
            }
        } else {
            flags.add("stateUnknownAtCutOff");
            stateAtCutOff = { state: null, substate: null, source: "unknown" };
        }
    }

    const stateHistory = events.filter(isStateChange);
    if (
        stateAtCutOff.state === "published" &&
        !stateHistory.some((entry) => entry.to === "published")
    ) {
        flags.add("publishedTransitionUnrecorded");
    }

    // Who holds the task at the cut-off: the last row that says so, else
    // the document when it is not later than the cut-off.
    const reviewData = isRecord(task.machine?.context?.reviewData)
        ? task.machine!.context!.reviewData!
        : {};
    const lastRow = inScope.length ? inScope[inScope.length - 1] : null;
    const useDocument =
        reviewData.usersId !== undefined &&
        (lastRow === null || (documentIsCurrent && later.length === 0));
    const lastWithAssignees = [...inScope]
        .reverse()
        .find((row) => row.assigneeIds !== null);

    return {
        stateHistory,
        events,
        rejected,
        duplicateRows,
        rowsAfterCutOff: later.length + rejectedAfterCutOff,
        stateAtCutOff,
        assigneeIds: useDocument
            ? toIdList(reviewData.usersId)
            : lastWithAssignees?.assigneeIds ?? [],
        crossCheckerId: useDocument
            ? toIdString(reviewData.crossCheckerId)
            : lastRow?.crossCheckerId ?? null,
        reviewerId: useDocument
            ? toIdString(reviewData.reviewerId)
            : lastRow?.reviewerId ?? null,
        taskCreatedAtMs: createdAtMs,
        flags: [...flags],
    };
}
