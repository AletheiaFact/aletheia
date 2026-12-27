/**
 * INST-8 (#2498): one flat metrics record per review task, as of a cut-off.
 *
 * The record carries no personal data. User ids never leave this module:
 * each one is replaced by an opaque token (see `Pseudonymize`) that is only
 * good for counting distinct people inside one run.
 */
import {
    classifyNamespace,
    NamespaceClassification,
    NamespaceType,
    NamespaceTypeMap,
} from "./namespace";
import { isRecord, toEpochMs, toIdString, toIso } from "./normalize";
import {
    computeCycleMetrics,
    computeStageDurations,
    CycleMetrics,
} from "./durations";
import {
    CLOSED_STATES,
    reconstructTimeline,
    TaskFlag,
    TimelineResult,
} from "./timeline";
import { canonicalTimestamps, PublishedAtPolicy } from "./timestamps";
import type {
    ClaimReviewInput,
    HistoryRowInput,
    ReviewTaskInput,
    TargetInput,
} from "./types";

/**
 * Workflow states that get a time-in-state column, with the key used in
 * field names and metric ids. `published` and `rejectedRequest` close a
 * task; `assignedRequest` belongs to verification requests, which are not
 * fact-checks and are left out of every timing.
 */
export const STAGE_KEYS = {
    unassigned: "unassigned",
    assigned: "assigned",
    summarized: "summarized",
    reported: "reported",
    selectCrossChecker: "selectCrossChecker",
    "cross-checking": "crossChecking",
    addCommentCrossChecking: "addCommentCrossChecking",
    selectReviewer: "selectReviewer",
    submitted: "submitted",
    rejected: "rejected",
} as const;

export type StageState = keyof typeof STAGE_KEYS;
export type StageKey = typeof STAGE_KEYS[StageState];

type DwellFields = { [K in StageKey as `dwellMs_${K}`]: number | null };

/** Replaces a user id with a token that cannot be turned back into it. */
export type Pseudonymize = (userId: string) => string;

/**
 * Tokens numbered by order of first appearance (`u1`, `u2`, …). They mean
 * nothing outside the run that made them, which is all a count needs. A
 * caller that must recognise the same person across runs passes a keyed
 * hash (HMAC with a secret salt) instead.
 */
export function createSequentialPseudonymizer(): Pseudonymize {
    const tokens = new Map<string, string>();
    return (userId) => {
        let token = tokens.get(userId);
        if (!token) {
            token = `u${tokens.size + 1}`;
            tokens.set(userId, token);
        }
        return token;
    };
}

export interface TaskMetricsRecord extends DwellFields {
    taskId: string;
    dataHash: string | null;
    nameSpace: string | null;
    isCore: boolean;
    namespaceType: NamespaceType;
    namespaceTypeSource: NamespaceClassification["source"];
    reportModel: string | null;
    reviewTaskType: string | null;
    asOf: string;

    taskCreatedAt: string | null;
    /** UTC year the task was created in. */
    cohortYear: number | null;
    claimSubmittedAt: string | null;
    claimSubmittedAtSource: string | null;
    firstAssignedAt: string | null;
    firstReportedAt: string | null;
    firstCrossCheckingAt: string | null;
    firstSubmittedAt: string | null;
    /** First time the workflow state became `published`. */
    internalPublishedAt: string | null;
    internalPublishedCount: number;
    /** Creation of the public claim review (first one unless asked otherwise). */
    publishedAt: string | null;
    publishedAtPolicy: PublishedAtPolicy;
    claimReviewId: string | null;
    claimReviewCount: number;
    publicClaimReviewCount: number;
    targetDeleted: boolean | null;

    stateAtCutOff: string | null;
    stateSource: string;
    /** null when the state at the cut-off is unknown. */
    isOpen: boolean | null;
    lastActivityAt: string | null;
    idleDays: number | null;
    /** null when the review form's fields were not exported. */
    hasReviewContent: boolean | null;

    hasHistory: boolean;
    historyRows: number;
    transitions: number;
    draftSaves: number;
    sameStateUpdates: number;
    duplicateRows: number;
    unrecognisedRows: number;
    chainGaps: number;
    /** Rows whose `type` says "published" while the state is something else. */
    typeFallbackRows: number;
    /** First row with `type: "published"`, whatever its state: the misreading. */
    firstTypePublishedAt: string | null;
    unattributedMs: number;

    assignmentToReportMs: number | null;
    crossCheckMs: number | null;
    approvalToPublicationMs: number | null;
    internalPublishedToPublicReviewMs: number | null;
    taskCreatedToInternalPublishedMs: number | null;
    taskCreatedToPublicReviewMs: number | null;
    claimSubmittedToInternalPublishedMs: number | null;
    claimSubmittedToPublicReviewMs: number | null;
    rejections: number;
    reworks: number;
    releases: number;
    reassignments: number;
    crossChecked: boolean;

    /** Rows written by a machine client; those are not counted as people. */
    integrationRows: number;
    /** Opaque tokens of the people who wrote a history row. Parallel arrays. */
    actorTokens: string[];
    actorRows: number[];
    actorLastActivityMs: number[];
    /** Opaque tokens of the task's assignees at the cut-off. */
    assigneeTokens: string[];
    flags: TaskFlag[];
}

export interface TaskMetricsInput {
    task: ReviewTaskInput;
    historyRows: HistoryRowInput[];
    claimReviews: ClaimReviewInput[];
    target?: TargetInput | null;
}

export interface BuildTaskMetricsOptions {
    /** The cut-off: nothing after this instant is counted. */
    asOfMs: number;
    /** When the documents were read (the export date). */
    snapshotAtMs?: number;
    namespaceMap?: NamespaceTypeMap;
    useDefaultNamespaceRules?: boolean;
    publishedAtPolicy?: PublishedAtPolicy;
    pseudonymize?: Pseudonymize;
    duplicateWindowMs?: number;
}

export type BuildTaskMetricsResult =
    | { record: TaskMetricsRecord; timeline: TimelineResult; skipped: null }
    | {
          record: null;
          timeline: null;
          skipped: "task-id-unreadable" | "created-after-cut-off";
      };

const DAY_MS = 24 * 60 * 60 * 1000;

const text = (value: unknown) =>
    typeof value === "string" && value.length > 0 ? value : null;

function readReviewContent(task: ReviewTaskInput): boolean | null {
    const reviewData = task.machine?.context?.reviewData;
    if (!isRecord(reviewData)) {
        return null;
    }
    const { summary, report, classification, visualEditor } = reviewData;
    if (
        [summary, report, classification, visualEditor].every(
            (field) => field === undefined
        )
    ) {
        return null;
    }
    return (
        text(summary) !== null ||
        text(report) !== null ||
        text(classification) !== null ||
        (visualEditor !== undefined && visualEditor !== null)
    );
}

export function buildTaskMetrics(
    input: TaskMetricsInput,
    options: BuildTaskMetricsOptions
): BuildTaskMetricsResult {
    const { task } = input;
    const { asOfMs, snapshotAtMs } = options;
    const pseudonymize =
        options.pseudonymize ?? createSequentialPseudonymizer();
    const taskId = toIdString(task._id);
    if (!taskId) {
        return { record: null, timeline: null, skipped: "task-id-unreadable" };
    }

    const timeline = reconstructTimeline(task, input.historyRows, {
        asOfMs,
        snapshotAtMs,
        duplicateWindowMs: options.duplicateWindowMs,
    });
    const createdAtMs = timeline.taskCreatedAtMs;
    if (createdAtMs !== null && createdAtMs > asOfMs) {
        return {
            record: null,
            timeline: null,
            skipped: "created-after-cut-off",
        };
    }

    const stages = computeStageDurations(timeline.stateHistory);
    const timestamps = canonicalTimestamps({
        task,
        stateHistory: timeline.stateHistory,
        claimReviews: input.claimReviews,
        target: input.target,
        asOfMs,
        publishedAtPolicy: options.publishedAtPolicy,
    });
    const cycle: CycleMetrics = computeCycleMetrics(
        timeline.stateHistory,
        stages,
        timestamps,
        createdAtMs
    );
    const nameSpace = text(task.nameSpace);
    const namespace = classifyNamespace(nameSpace, {
        map: options.namespaceMap,
        useDefaultRules: options.useDefaultNamespaceRules,
    });

    const recorded = timeline.events.filter(
        (event) => event.kind !== "inferredInitial"
    );
    const actors = new Map<string, { rows: number; lastMs: number }>();
    let integrationRows = 0;
    for (const event of recorded) {
        if (event.byRole === "integration") {
            // A machine client (chatbot, MCP agent) is not a person.
            integrationRows++;
            continue;
        }
        if (event.byUserId === null) {
            continue;
        }
        const token = pseudonymize(event.byUserId);
        const actor = actors.get(token) ?? { rows: 0, lastMs: event.atMs };
        actor.rows++;
        actor.lastMs = Math.max(actor.lastMs, event.atMs);
        actors.set(token, actor);
    }

    const documentIsCurrent =
        snapshotAtMs !== undefined && asOfMs >= snapshotAtMs;
    const updatedAtMs = toEpochMs(task.updatedAt);
    const documentUnchangedSinceCutOff =
        documentIsCurrent || (updatedAtMs !== null && updatedAtMs <= asOfMs);
    const lastEventMs = recorded.length
        ? recorded[recorded.length - 1].atMs
        : null;
    const activity = [
        createdAtMs,
        lastEventMs,
        updatedAtMs !== null && updatedAtMs <= asOfMs ? updatedAtMs : null,
    ].filter((ms): ms is number => ms !== null);
    const lastActivityMs = activity.length ? Math.max(...activity) : null;

    const state = timeline.stateAtCutOff.state;
    // Rows whose `type` is "published": the fallback, or a real publication
    // written with the type the writer gives it.
    const typePublished = recorded.find(
        (event) =>
            event.flags.includes("typeFallback") ||
            (event.to === "published" &&
                !event.flags.includes("typeUpdate") &&
                !event.flags.includes("typeUnexpected"))
    );
    const dwell = Object.fromEntries(
        Object.entries(STAGE_KEYS).map(([stateName, key]) => [
            `dwellMs_${key}`,
            stages.dwellMs[stateName] ?? null,
        ])
    ) as DwellFields;
    const historyRows =
        recorded.length + timeline.duplicateRows + timeline.rejected.length;

    const record: TaskMetricsRecord = {
        taskId,
        dataHash: text(task.data_hash),
        nameSpace,
        isCore: namespace.isCore,
        namespaceType: namespace.namespaceType,
        namespaceTypeSource: namespace.source,
        reportModel: text(task.reportModel),
        reviewTaskType: text(task.reviewTaskType),
        asOf: toIso(asOfMs),

        taskCreatedAt: toIso(createdAtMs),
        cohortYear:
            createdAtMs === null
                ? null
                : new Date(createdAtMs).getUTCFullYear(),
        claimSubmittedAt: toIso(timestamps.claimSubmittedAtMs),
        claimSubmittedAtSource: timestamps.claimSubmittedAtSource,
        firstAssignedAt: toIso(stages.firstEnteredAtMs.assigned ?? null),
        firstReportedAt: toIso(stages.firstEnteredAtMs.reported ?? null),
        firstCrossCheckingAt: toIso(
            stages.firstEnteredAtMs["cross-checking"] ?? null
        ),
        firstSubmittedAt: toIso(stages.firstEnteredAtMs.submitted ?? null),
        internalPublishedAt: toIso(timestamps.internalPublishedAtMs),
        internalPublishedCount: timestamps.internalPublishedCount,
        publishedAt: toIso(timestamps.publishedAtMs),
        publishedAtPolicy: timestamps.publishedAtPolicy,
        claimReviewId: timestamps.claimReviewId,
        claimReviewCount: timestamps.claimReviewCount,
        publicClaimReviewCount: timestamps.publicClaimReviewCount,
        targetDeleted: timestamps.targetDeleted,

        stateAtCutOff: state,
        stateSource: timeline.stateAtCutOff.source,
        isOpen: state === null ? null : !CLOSED_STATES.includes(state),
        lastActivityAt: toIso(lastActivityMs),
        idleDays:
            lastActivityMs === null ? null : (asOfMs - lastActivityMs) / DAY_MS,
        hasReviewContent: documentUnchangedSinceCutOff
            ? readReviewContent(task)
            : null,

        hasHistory: historyRows > 0,
        historyRows,
        transitions: recorded.filter((event) => event.kind === "transition")
            .length,
        draftSaves: recorded.filter((event) => event.kind === "draftSave")
            .length,
        sameStateUpdates: recorded.filter(
            (event) => event.kind === "sameStateUpdate"
        ).length,
        duplicateRows: timeline.duplicateRows,
        unrecognisedRows: timeline.rejected.length,
        chainGaps: recorded.filter((event) => event.chainGap).length,
        typeFallbackRows: recorded.filter((event) =>
            event.flags.includes("typeFallback")
        ).length,
        firstTypePublishedAt: toIso(typePublished?.atMs ?? null),
        unattributedMs: stages.unattributedMs,

        ...dwell,
        assignmentToReportMs: cycle.assignmentToReportMs,
        crossCheckMs: cycle.crossCheckMs,
        approvalToPublicationMs: cycle.approvalToPublicationMs,
        internalPublishedToPublicReviewMs:
            cycle.internalPublishedToPublicReviewMs,
        taskCreatedToInternalPublishedMs:
            cycle.taskCreatedToInternalPublishedMs,
        taskCreatedToPublicReviewMs: cycle.taskCreatedToPublicReviewMs,
        claimSubmittedToInternalPublishedMs:
            cycle.claimSubmittedToInternalPublishedMs,
        claimSubmittedToPublicReviewMs: cycle.claimSubmittedToPublicReviewMs,
        rejections: cycle.rejections,
        reworks: cycle.reworks,
        releases: cycle.releases,
        reassignments: recorded.filter((event) =>
            event.flags.includes("reassigned")
        ).length,
        crossChecked: cycle.crossChecked,

        integrationRows,
        actorTokens: [...actors.keys()],
        actorRows: [...actors.values()].map((actor) => actor.rows),
        actorLastActivityMs: [...actors.values()].map((actor) => actor.lastMs),
        assigneeTokens: timeline.assigneeIds
            .filter((id) => !id.startsWith("m2m:"))
            .map(pseudonymize),
        flags: timeline.flags,
    };
    return { record, timeline, skipped: null };
}
