/**
 * Turns flat task records into named metrics.
 *
 * A metric id is `<metric>.<scope>[.<cohort>]`, e.g.
 * `tasks.withHistory.core` or
 * `stage.approvalToPublication.medianHours.ns.my-hub.y2025`. Ids are stable:
 * documents reference them as `{{m:<id>}}`.
 *
 * - scope: `all`, `core` (namespace `main`), `nonCore`, `type.<type>`
 *   (hub, workshop, test, event, unclassified) or `ns.<slug>` (one namespace)
 * - cohort: absent for every year, `y<YYYY>` for tasks created that UTC
 *   year, or a named range (`y2025_2026`, the reference of #2506)
 *
 * The two confounders the July 2026 analysis tripped on are separate
 * filters: namespace (#2491) is the scope, time (#2506) is the cohort.
 */
import type { ClaimRecord } from "./claims";
import { NAMESPACE_TYPES, NamespaceType } from "./namespace";
import { toIso } from "./normalize";
import { quantile, round } from "./stats";
import { STAGE_KEYS, StageKey, TaskMetricsRecord } from "./task-metrics";

export type MetricUnit =
    | "tasks"
    | "claims"
    | "people"
    | "rows"
    | "hours"
    | "days"
    | "ratio";

export interface ImpactMetric {
    id: string;
    /** null when the metric is not computable; `reason` says why. */
    value: number | null;
    unit: MetricUnit;
    /** Observations behind the value (the denominator for a ratio). */
    n: number;
    definition: string;
    status: "ok" | "notComputable";
    reason?: string;
    metric: string;
    scope: string;
    cohort: string;
}

export interface CohortDefinition {
    id: string;
    /** First and last UTC year of task creation, both included. */
    fromYear: number;
    toYear: number;
}

/** "Current state" cohort that #2506 asks every cadence report to lead with. */
export const REFERENCE_COHORT: CohortDefinition = {
    id: "y2025_2026",
    fromYear: 2025,
    toYear: 2026,
};

export interface AggregateOptions {
    asOfMs: number;
    /**
     * Claim records, for the `claims.*` metrics. Leave out (or null) when the
     * claims were not exported: those metrics are then not computable.
     */
    claims?: ClaimRecord[] | null;
    /**
     * Years that get a `y<YYYY>` cohort even when no row was created in
     * them, so their ids exist whatever the data. Years found in the data
     * are always added.
     */
    years?: { from: number; to: number };
    /** Named year ranges besides the per-year cohorts. Default: 2025–2026. */
    cohorts?: CohortDefinition[];
    /** Below this many people, a top-1 share would describe one person. */
    minPeopleForShare?: number;
}

export interface MetricSlice {
    id: string;
    label: string;
    tasks: number;
    /** null when the claims were not exported. */
    claims: number | null;
}

export interface AggregateResult {
    asOf: string;
    metrics: ImpactMetric[];
    scopes: MetricSlice[];
    cohorts: MetricSlice[];
}

type Records = TaskMetricsRecord[];
type Computed = { value: number | null; n: number; reason?: string };
interface Context {
    asOfMs: number;
    minPeopleForShare: number;
}
interface Spec<T> {
    key: string;
    unit: MetricUnit;
    definition: string;
    compute: (records: T[], context: Context) => Computed;
}
type MetricSpec = Spec<TaskMetricsRecord>;
/** What a row needs for the scope and cohort filters. */
interface Sliceable {
    nameSpace: string | null;
    isCore: boolean;
    namespaceType: NamespaceType;
    cohortYear: number | null;
}

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const NO_FACT_CHECKS =
    'Verification-request tasks (reportModel "Request") are not fact-checks and are left out.';
const TIMED = `Tasks with a history row that is not understood are left out. ${NO_FACT_CHECKS}`;

const isRequest = (record: TaskMetricsRecord) =>
    record.reportModel === "Request";
/** Tasks whose timings can be trusted and that are fact-checking work. */
const timed = (records: Records) =>
    records.filter(
        (record) => !isRequest(record) && record.unrecognisedRows === 0
    );
const factChecks = (records: Records) =>
    records.filter((record) => !isRequest(record));

const count = (
    key: string,
    definition: string,
    predicate: (record: TaskMetricsRecord) => boolean,
    population: (records: Records) => Records = (records) => records
): MetricSpec => ({
    key,
    unit: "tasks",
    definition,
    compute: (records) => {
        const base = population(records);
        return { value: base.filter(predicate).length, n: base.length };
    },
});

const STATS = [
    { id: "median", q: 0.5, label: "Median" },
    { id: "p25", q: 0.25, label: "25th percentile" },
    { id: "p75", q: 0.75, label: "75th percentile" },
] as const;

/** median / p25 / p75 of one duration field, in hours and optionally days. */
function distribution(
    key: string,
    what: string,
    pick: (record: TaskMetricsRecord) => number | null,
    units: Array<"hours" | "days">,
    population: (records: Records) => Records = timed
): MetricSpec[] {
    return units.flatMap((unit) =>
        STATS.map(
            (stat): MetricSpec => ({
                key: `${key}.${stat.id}${unit === "hours" ? "Hours" : "Days"}`,
                unit,
                definition:
                    `${stat.label}, in ${unit}, of ${what} ` +
                    `n is the number of tasks that have both ends of the interval. ` +
                    `Quantiles interpolate linearly between ranks. ${TIMED}`,
                compute: (records) => {
                    const values = population(records)
                        .map(pick)
                        .filter((value): value is number => value !== null);
                    const result = quantile(values, stat.q);
                    return result === null
                        ? {
                              value: null,
                              n: 0,
                              reason: "no task in this slice has both ends of the interval",
                          }
                        : {
                              value: round(
                                  result /
                                      (unit === "hours" ? HOUR_MS : DAY_MS),
                                  2
                              ),
                              n: values.length,
                          };
                },
            })
        )
    );
}

const ratio = (
    key: string,
    definition: string,
    numerator: (record: TaskMetricsRecord) => boolean,
    denominator: (records: Records) => Records
): MetricSpec => ({
    key,
    unit: "ratio",
    definition,
    compute: (records) => {
        const base = denominator(records);
        return base.length === 0
            ? { value: null, n: 0, reason: "the denominator is empty" }
            : {
                  value: round(base.filter(numerator).length / base.length, 4),
                  n: base.length,
              };
    },
});

const isTestOrWorkshop = (record: Sliceable) =>
    record.namespaceType === "test" || record.namespaceType === "workshop";
const hasPublicReview = (record: TaskMetricsRecord) =>
    record.publishedAt !== null;
const hasAnyReview = (record: TaskMetricsRecord) => record.claimReviewCount > 0;
const isOpenFactCheck = (record: TaskMetricsRecord) =>
    record.isOpen === true && !isRequest(record);

const IDLE_BUCKETS = [
    { id: "d0_30", min: 0, max: 30, label: "at most 30 days" },
    {
        id: "d31_90",
        min: 30,
        max: 90,
        label: "more than 30 and at most 90 days",
    },
    {
        id: "d91_180",
        min: 90,
        max: 180,
        label: "more than 90 and at most 180 days",
    },
    {
        id: "d181_365",
        min: 180,
        max: 365,
        label: "more than 180 and at most 365 days",
    },
    { id: "d366plus", min: 365, max: Infinity, label: "more than 365 days" },
] as const;

const BACKLOG =
    "Open: the state at the cut-off is known and is neither `published` nor `rejectedRequest`. " +
    "Idle time runs from the last recorded activity (a history row, the task's creation, or its " +
    "`updatedAt` when not later than the cut-off) to the cut-off.";

const stageLabel: Record<StageKey, string> = {
    unassigned: "`unassigned` (waiting for someone to take it)",
    assigned: "`assigned` (researching and writing)",
    summarized: "`summarized` (a step that existed from 2022-10 to 2023-09)",
    reported: "`reported` (report finished, waiting to be sent on)",
    selectCrossChecker: "`selectCrossChecker` (waiting for a cross-checker)",
    crossChecking: "`cross-checking`",
    addCommentCrossChecking:
        "`addCommentCrossChecking` (cross-checker writing the comment)",
    selectReviewer: "`selectReviewer` (waiting for a reviewer)",
    submitted: "`submitted` (with the reviewer, awaiting approval)",
    rejected: "`rejected` (reviewer writing the rejection)",
};

interface People {
    rows: Map<string, number>;
    last: Map<string, number>;
}

function actorsOf(records: Records): People {
    const rows = new Map<string, number>();
    const last = new Map<string, number>();
    for (const record of records) {
        record.actorTokens.forEach((token, index) => {
            rows.set(token, (rows.get(token) ?? 0) + record.actorRows[index]);
            last.set(
                token,
                Math.max(
                    last.get(token) ?? 0,
                    record.actorLastActivityMs[index]
                )
            );
        });
    }
    return { rows, last };
}

function assigneesOf(records: Records): Map<string, number> {
    const tasks = new Map<string, number>();
    for (const record of records) {
        for (const token of new Set(record.assigneeTokens)) {
            tasks.set(token, (tasks.get(token) ?? 0) + 1);
        }
    }
    return tasks;
}

const people = (
    key: string,
    definition: string,
    compute: MetricSpec["compute"]
): MetricSpec => ({ key, unit: "people", definition, compute });

const ACTORS =
    "A contributor is a distinct user who wrote at least one history row of a review task " +
    "(a state change or a recorded save) at or before the cut-off. Rows whose user was " +
    "anonymised or never recorded cannot be attributed, and rows written by a machine " +
    "client (chatbot, agent) are not a person: neither is counted. " +
    "Identities are replaced by opaque tokens before counting.";

function activeWithin(days: number): MetricSpec {
    return people(
        `contributors.actors.active${days}d`,
        `Contributors with a history row in the ${days} days before the cut-off. ${ACTORS}`,
        (records, { asOfMs }) => {
            const { last } = actorsOf(records);
            const since = asOfMs - days * DAY_MS;
            return {
                value: [...last.values()].filter((ms) => ms > since).length,
                n: last.size,
            };
        }
    );
}

const SPECS: MetricSpec[] = [
    count(
        "tasks.total",
        "Review tasks created at or before the cut-off.",
        () => true
    ),
    count(
        "tasks.withHistory",
        "Review tasks with at least one row in `histories` (targetModel `ReviewTask` or the " +
            "older `ClaimReviewTask`) at or before the cut-off, of any shape.",
        (record) => record.hasHistory
    ),
    count(
        "tasks.withoutHistory",
        "Review tasks with no row in `histories` at or before the cut-off: created by a path " +
            "that records none (a draft auto-created on first save, a task fed to the work queue) " +
            "or older than the history module (2022-08-02).",
        (record) => !record.hasHistory
    ),
    count(
        "tasks.withPublicReview",
        "Review tasks whose `data_hash` has a public claim review (published, not hidden, not " +
            "deleted at the time of the export) created at or before the cut-off.",
        hasPublicReview
    ),
    count(
        "tasks.withAnyReview",
        "Review tasks whose `data_hash` has a claim review of any status (hidden and deleted " +
            "ones included) created at or before the cut-off.",
        hasAnyReview
    ),
    count(
        "tasks.withHistoryAndPublicReview",
        "Review tasks with at least one history row and a public claim review. " +
            "n is the number of tasks with history.",
        hasPublicReview,
        (records) => records.filter((record) => record.hasHistory)
    ),
    count(
        "tasks.withHistoryAndAnyReview",
        "Review tasks with at least one history row and a claim review of any status. " +
            "n is the number of tasks with history.",
        hasAnyReview,
        (records) => records.filter((record) => record.hasHistory)
    ),
    count(
        "tasks.internallyPublished",
        "Review tasks with a history row that moves them to the workflow state `published`. " +
            NO_FACT_CHECKS,
        (record) => record.internalPublishedAt !== null,
        factChecks
    ),
    count(
        "tasks.publishedWithoutPublicReview",
        "Review tasks in the workflow state `published` at the cut-off with no public claim " +
            `review. ${NO_FACT_CHECKS}`,
        (record) =>
            record.stateAtCutOff === "published" && !hasPublicReview(record),
        factChecks
    ),
    count(
        "tasks.reportModel.factChecking",
        "Review tasks whose reportModel is `Fact-checking`.",
        (record) => record.reportModel === "Fact-checking"
    ),
    count(
        "tasks.reportModel.informativeNews",
        "Review tasks whose reportModel is `Informative News`.",
        (record) => record.reportModel === "Informative News"
    ),
    count(
        "tasks.reportModel.request",
        "Review tasks whose reportModel is `Request` (triage of a verification request).",
        isRequest
    ),
    count(
        "tasks.reportModel.other",
        "Review tasks whose reportModel is missing or not one of the three known values.",
        (record) =>
            !["Fact-checking", "Informative News", "Request"].includes(
                record.reportModel ?? ""
            )
    ),
    count(
        "tasks.testOrWorkshop",
        "Review tasks in a namespace of type test or workshop: activity that is not " +
            "fact-checking production.",
        isTestOrWorkshop
    ),
    ratio(
        "tasks.testOrWorkshopShare",
        "Share of review tasks that are in a namespace of type test or workshop. " +
            "n is the number of tasks in the slice.",
        isTestOrWorkshop,
        (records) => records
    ),
    {
        key: "tasks.targetDeleted",
        unit: "tasks",
        definition:
            "Review tasks whose claim (or source) is soft-deleted. n is the number of tasks " +
            "whose target row was in the export. Deleted targets stay in every other metric.",
        compute: (records) => {
            const known = records.filter(
                (record) => record.targetDeleted !== null
            );
            return known.length === 0
                ? {
                      value: null,
                      n: 0,
                      reason: "the targets (claims) were not exported",
                  }
                : {
                      value: known.filter((record) => record.targetDeleted)
                          .length,
                      n: known.length,
                  };
        },
    },

    ...(Object.entries(STAGE_KEYS) as Array<[string, StageKey]>).flatMap(
        ([, key]) =>
            distribution(
                `stage.${key}`,
                `the time a task spent in the workflow state ${stageLabel[key]}, summed over ` +
                    `its completed visits.`,
                (record) => record[`dwellMs_${key}`],
                ["hours"]
            )
    ),
    ...distribution(
        "stage.assignmentToReport",
        "the time from a task's first `assigned` to its first `reported`.",
        (record) => record.assignmentToReportMs,
        ["hours"]
    ),
    ...distribution(
        "stage.crossCheck",
        "the time a task spent in the cross-check states (`selectCrossChecker`, " +
            "`cross-checking`, `addCommentCrossChecking`), summed over completed visits.",
        (record) => record.crossCheckMs,
        ["hours"]
    ),
    ...distribution(
        "stage.approvalToPublication",
        "the time from a task's first `submitted` (report sent to the reviewer) to the first " +
            "`published` workflow state after it; a rejection and rework in between is included.",
        (record) => record.approvalToPublicationMs,
        ["hours"]
    ),

    ...distribution(
        "cycle.taskCreatedToInternalPublished",
        "the time from the creation of the review task to its first `published` workflow state.",
        (record) => record.taskCreatedToInternalPublishedMs,
        ["hours", "days"]
    ),
    ...distribution(
        "cycle.taskCreatedToPublicReview",
        "the time from the creation of the review task to the creation of its public claim review.",
        (record) => record.taskCreatedToPublicReviewMs,
        ["hours", "days"]
    ),
    ...distribution(
        "cycle.claimSubmittedToInternalPublished",
        "the time from the creation of the claim (or source) under review to the task's first " +
            "`published` workflow state.",
        (record) => record.claimSubmittedToInternalPublishedMs,
        ["hours", "days"]
    ),
    ...distribution(
        "cycle.claimSubmittedToPublicReview",
        "the time from the creation of the claim (or source) under review to the creation of " +
            "its public claim review.",
        (record) => record.claimSubmittedToPublicReviewMs,
        ["hours", "days"]
    ),
    ...distribution(
        "gap.internalPublishedToPublicReview",
        "the time from a task's first `published` workflow state to the creation of its public " +
            "claim review (the first public review of its `data_hash`). Negative when the review " +
            "is older than the transition.",
        (record) => record.internalPublishedToPublicReviewMs,
        ["hours", "days"]
    ),
    count(
        "gap.internalPublishedToPublicReview.negativeCount",
        "Tasks whose public claim review is older than their first `published` workflow state. " +
            `n is the number of tasks with both. ${TIMED}`,
        (record) => (record.internalPublishedToPublicReviewMs ?? 0) < 0,
        (records) =>
            timed(records).filter(
                (record) => record.internalPublishedToPublicReviewMs !== null
            )
    ),

    count(
        "backlog.open",
        `Open fact-checking tasks at the cut-off. ${BACKLOG} ${NO_FACT_CHECKS}`,
        isOpenFactCheck,
        factChecks
    ),
    count(
        "backlog.openStarted",
        "Open fact-checking tasks somebody has taken: open and not in `unassigned` " +
            `(which is where the work queue parks sentences nobody started). ${BACKLOG}`,
        (record) =>
            isOpenFactCheck(record) && record.stateAtCutOff !== "unassigned",
        factChecks
    ),
    count(
        "backlog.openIncludingRequests",
        `Open review tasks of every reportModel at the cut-off. ${BACKLOG}`,
        (record) => record.isOpen === true
    ),
    count(
        "backlog.stateUnknown",
        "Tasks whose state at the cut-off cannot be derived (no row at or before it and a " +
            "later history). They are in no backlog count.",
        (record) => record.isOpen === null
    ),
    ...IDLE_BUCKETS.map((bucket) =>
        count(
            `backlog.idle.${bucket.id}`,
            `Open fact-checking tasks idle for ${bucket.label}. n is the number of open ` +
                `fact-checking tasks. ${BACKLOG}`,
            (record) =>
                record.idleDays !== null &&
                record.idleDays > (bucket.min === 0 ? -Infinity : bucket.min) &&
                record.idleDays <= bucket.max,
            (records) => records.filter(isOpenFactCheck)
        )
    ),
    {
        key: "backlog.idleMedianDays",
        unit: "days",
        definition: `Median idle time, in days, of open fact-checking tasks. ${BACKLOG}`,
        compute: (records) => {
            const values = records
                .filter(isOpenFactCheck)
                .map((record) => record.idleDays)
                .filter((value): value is number => value !== null);
            const median = quantile(values, 0.5);
            return median === null
                ? { value: null, n: 0, reason: "no open task in this slice" }
                : { value: round(median, 2), n: values.length };
        },
    },
    ...(Object.entries(STAGE_KEYS) as Array<[string, StageKey]>).map(
        ([state, key]) =>
            count(
                `backlog.state.${key}`,
                `Open fact-checking tasks in the workflow state \`${state}\` at the cut-off. ` +
                    "n is the number of open fact-checking tasks.",
                (record) => record.stateAtCutOff === state,
                (records) => records.filter(isOpenFactCheck)
            )
    ),
    {
        key: "backlog.withoutContent",
        unit: "tasks",
        definition:
            "Open fact-checking tasks whose review form is empty (no summary, report, " +
            "classification or editor document). n is the number of open tasks whose form " +
            "fields were exported and are not later than the cut-off.",
        compute: (records) => {
            const known = records
                .filter(isOpenFactCheck)
                .filter((record) => record.hasReviewContent !== null);
            return known.length === 0
                ? {
                      value: null,
                      n: 0,
                      reason: "the review form fields were not exported, or the tasks changed after the cut-off",
                  }
                : {
                      value: known.filter((record) => !record.hasReviewContent)
                          .length,
                      n: known.length,
                  };
        },
    },

    ratio(
        "crossCheck.coveragePublished",
        "Share of internally published `Fact-checking` tasks whose history passes through " +
            "`cross-checking`. n is the number of `Fact-checking` tasks with a recorded " +
            "transition to `published`.",
        (record) => record.crossChecked,
        (records) =>
            records.filter(
                (record) =>
                    record.reportModel === "Fact-checking" &&
                    record.internalPublishedAt !== null
            )
    ),
    ratio(
        "crossCheck.coverageAllTasks",
        "Share of `Fact-checking` tasks with history whose history passes through " +
            "`cross-checking`, published or not. n is the number of such tasks.",
        (record) => record.crossChecked,
        (records) =>
            records.filter(
                (record) =>
                    record.reportModel === "Fact-checking" && record.hasHistory
            )
    ),

    people(
        "contributors.actors.total",
        `Contributors, all time up to the cut-off. ${ACTORS}`,
        (records) => {
            const size = actorsOf(records).rows.size;
            return { value: size, n: size };
        }
    ),
    activeWithin(30),
    activeWithin(90),
    activeWithin(365),
    people(
        "contributors.actors.oneOff",
        `Contributors with exactly one history row. n is the number of contributors. ${ACTORS}`,
        (records) => {
            const { rows } = actorsOf(records);
            return {
                value: [...rows.values()].filter((total) => total === 1).length,
                n: rows.size,
            };
        }
    ),
    people(
        "contributors.actors.oneTask",
        `Contributors whose history rows are all on one review task. n is the number of contributors. ${ACTORS}`,
        (records) => {
            const tasks = new Map<string, number>();
            for (const record of records) {
                for (const token of record.actorTokens) {
                    tasks.set(token, (tasks.get(token) ?? 0) + 1);
                }
            }
            return {
                value: [...tasks.values()].filter((total) => total === 1)
                    .length,
                n: tasks.size,
            };
        }
    ),
    {
        key: "contributors.actors.top1Share",
        unit: "ratio",
        definition:
            "Share of attributed history rows written by the single most active contributor. " +
            `n is the number of attributed rows. ${ACTORS}`,
        compute: (records, { minPeopleForShare }) => {
            const totals = [...actorsOf(records).rows.values()];
            const all = totals.reduce((sum, total) => sum + total, 0);
            return totals.length < minPeopleForShare
                ? {
                      value: null,
                      n: all,
                      reason: `fewer than ${minPeopleForShare} contributors: a share would describe one person`,
                  }
                : { value: round(Math.max(...totals) / all, 4), n: all };
        },
    },
    people(
        "contributors.assignees.total",
        "Distinct users assigned to a review task (its `usersId`) at the cut-off.",
        (records) => {
            const size = assigneesOf(records).size;
            return { value: size, n: size };
        }
    ),
    people(
        "contributors.assignees.oneOff",
        "Users assigned to exactly one review task at the cut-off. n is the number of " +
            "distinct assignees.",
        (records) => {
            const totals = [...assigneesOf(records).values()];
            return {
                value: totals.filter((total) => total === 1).length,
                n: totals.length,
            };
        }
    ),
    {
        key: "contributors.assignees.top1Tasks",
        unit: "tasks",
        definition:
            "Review tasks assigned to the single most assigned user. n is the number of tasks " +
            "with at least one assignee.",
        compute: (records, { minPeopleForShare }) => {
            const totals = [...assigneesOf(records).values()];
            const assigned = records.filter(
                (record) => record.assigneeTokens.length > 0
            ).length;
            return totals.length < minPeopleForShare
                ? {
                      value: null,
                      n: assigned,
                      reason: `fewer than ${minPeopleForShare} assignees: the figure would describe one person`,
                  }
                : { value: Math.max(...totals), n: assigned };
        },
    },
    {
        key: "contributors.assignees.top1Share",
        unit: "ratio",
        definition:
            "Share of assigned review tasks that have the single most assigned user among " +
            "their assignees. n is the number of tasks with at least one assignee.",
        compute: (records, { minPeopleForShare }) => {
            const totals = [...assigneesOf(records).values()];
            const assigned = records.filter(
                (record) => record.assigneeTokens.length > 0
            ).length;
            return totals.length < minPeopleForShare
                ? {
                      value: null,
                      n: assigned,
                      reason: `fewer than ${minPeopleForShare} assignees: a share would describe one person`,
                  }
                : {
                      value: round(Math.max(...totals) / assigned, 4),
                      n: assigned,
                  };
        },
    },

    count(
        "quality.tasksWithChainGaps",
        "Tasks with history where at least one row does not start from the state the previous " +
            "row ended in: a state change that was not recorded. n is the number of tasks with history.",
        (record) => record.chainGaps > 0,
        (records) => records.filter((record) => record.hasHistory)
    ),
    count(
        "quality.tasksWithUnrecognisedRows",
        "Tasks with at least one history row of a shape that is not understood. They are left " +
            "out of every stage, cycle and gap metric. n is the number of tasks with history.",
        (record) => record.unrecognisedRows > 0,
        (records) => records.filter((record) => record.hasHistory)
    ),
    count(
        "quality.tasksWithDocumentStateMismatch",
        "Tasks whose document state differs from the last recorded row and no later row " +
            "explains it. n is the number of tasks with history.",
        (record) => record.flags.includes("documentStateMismatch"),
        (records) => records.filter((record) => record.hasHistory)
    ),
    count(
        "quality.publishedTransitionUnrecorded",
        "Tasks in the workflow state `published` at the cut-off with no row recording the " +
            "transition: their internal publication time is unknown.",
        (record) => record.flags.includes("publishedTransitionUnrecorded")
    ),
    count(
        "quality.historyStartsMidLife",
        "Tasks whose first row already has a previous state: the task existed before its " +
            "first recorded step. n is the number of tasks with history.",
        (record) => record.flags.includes("historyStartsMidLife"),
        (records) => records.filter((record) => record.hasHistory)
    ),
    {
        key: "quality.historyRows.typePublishedNotPublished",
        unit: "rows",
        definition:
            "History rows whose `type` is `published` although the state they record is not: " +
            "the writer's default for every plain-string state. n is the number of accepted rows.",
        compute: (records) => ({
            value: records.reduce(
                (sum, record) => sum + record.typeFallbackRows,
                0
            ),
            n: records.reduce(
                (sum, record) =>
                    sum +
                    record.historyRows -
                    record.unrecognisedRows -
                    record.duplicateRows,
                0
            ),
        }),
    },
    ...distribution(
        "diagnostic.typePublishedToPublicReview",
        'the time from a task\'s first history row with `type: "published"` (whatever state ' +
            "that row records) to its public claim review. This is NOT a publication delay: it " +
            "is what a reading of `type` instead of `details.after.value` would report, kept to " +
            "explain earlier figures.",
        (record) => {
            const from = Date.parse(record.firstTypePublishedAt ?? "");
            const to = Date.parse(record.publishedAt ?? "");
            return Number.isFinite(from) && Number.isFinite(to)
                ? to - from
                : null;
        },
        ["days"]
    ),
];

const CLAIMS =
    "A claim is a row of the `claims` collection created at or before the cut-off; " +
    "soft-deleted and hidden claims are included unless the metric says otherwise.";

const claimCount = (
    key: string,
    definition: string,
    predicate: (record: ClaimRecord) => boolean
): Spec<ClaimRecord> => ({
    key,
    unit: "claims",
    definition,
    compute: (records) => ({
        value: records.filter(predicate).length,
        n: records.length,
    }),
});

const CLAIM_SPECS: Spec<ClaimRecord>[] = [
    claimCount("claims.total", `Claims. ${CLAIMS}`, () => true),
    claimCount(
        "claims.visible",
        `Claims that are neither soft-deleted nor hidden at the time of the export. ${CLAIMS}`,
        (record) => !record.isDeleted && !record.isHidden
    ),
    claimCount(
        "claims.testOrWorkshop",
        `Claims in a namespace of type test or workshop. ${CLAIMS}`,
        isTestOrWorkshop
    ),
    {
        key: "claims.testOrWorkshopShare",
        unit: "ratio",
        definition:
            "Share of claims that are in a namespace of type test or workshop. " +
            `n is the number of claims in the slice. ${CLAIMS}`,
        compute: (records) =>
            records.length === 0
                ? { value: null, n: 0, reason: "no claim in this slice" }
                : {
                      value: round(
                          records.filter(isTestOrWorkshop).length /
                              records.length,
                          4
                      ),
                      n: records.length,
                  },
    },
];

/** The id-safe form of a namespace slug. */
const slugId = (slug: string) => slug.replace(/[^A-Za-z0-9_-]/g, "_");

interface Slice extends MetricSlice {
    match: (record: Sliceable) => boolean;
    /** Emitted even when empty, so its ids never disappear. */
    always: boolean;
}

const slice = (
    id: string,
    label: string,
    match: Slice["match"],
    always: boolean
): Slice => ({ id, label, match, always, tasks: 0, claims: null });

function buildScopes(rows: Sliceable[]): Slice[] {
    const scopes: Slice[] = [
        slice("all", "every namespace", () => true, true),
        slice(
            "core",
            "namespace `main` only (isCore)",
            (row) => row.isCore,
            true
        ),
        slice(
            "nonCore",
            "every namespace except `main`",
            (row) => !row.isCore,
            true
        ),
        ...NAMESPACE_TYPES.filter((type) => type !== "core").map((type) =>
            slice(
                `type.${type}`,
                `namespaces of type ${type}`,
                (row) => row.namespaceType === type,
                true
            )
        ),
    ];
    const slugs = [...new Set(rows.map((row) => row.nameSpace))].sort((a, b) =>
        (a ?? "") < (b ?? "") ? -1 : (a ?? "") > (b ?? "") ? 1 : 0
    );
    const used = new Set<string>();
    for (const slug of slugs) {
        let id = slug === null ? "ns._missing" : `ns.${slugId(slug)}`;
        while (used.has(id)) {
            id += "_";
        }
        used.add(id);
        scopes.push(
            slice(
                id,
                slug === null
                    ? "rows without a namespace"
                    : `namespace \`${slug}\``,
                (row) => row.nameSpace === slug,
                false
            )
        );
    }
    return scopes;
}

function buildCohorts(
    rows: Sliceable[],
    extra: CohortDefinition[],
    forced: AggregateOptions["years"]
): Slice[] {
    const years = rows
        .map((row) => row.cohortYear)
        .filter((year): year is number => year !== null);
    if (forced) {
        years.push(forced.from, forced.to);
    }
    const cohorts: Slice[] = [
        slice("", "created in any year", () => true, true),
    ];
    if (years.length > 0) {
        for (
            let year = Math.min(...years);
            year <= Math.max(...years);
            year++
        ) {
            cohorts.push(
                slice(
                    `y${year}`,
                    `created in ${year} (UTC)`,
                    (row) => row.cohortYear === year,
                    forced !== undefined &&
                        year >= forced.from &&
                        year <= forced.to
                )
            );
        }
    }
    for (const cohort of extra) {
        cohorts.push(
            slice(
                cohort.id,
                `created from ${cohort.fromYear} to ${cohort.toYear} (UTC)`,
                (row) =>
                    row.cohortYear !== null &&
                    row.cohortYear >= cohort.fromYear &&
                    row.cohortYear <= cohort.toYear,
                true
            )
        );
    }
    return cohorts;
}

const CLAIMS_NOT_EXPORTED = "the claims collection was not exported";

export function aggregateMetrics(
    records: Records,
    options: AggregateOptions
): AggregateResult {
    const context: Context = {
        asOfMs: options.asOfMs,
        minPeopleForShare: Math.max(1, options.minPeopleForShare ?? 3),
    };
    const asOf = toIso(options.asOfMs);
    const claims = options.claims ?? null;
    const everyRow: Sliceable[] = [...records, ...(claims ?? [])];
    const scopes = buildScopes(everyRow);
    const cohorts = buildCohorts(
        everyRow,
        options.cohorts ?? [REFERENCE_COHORT],
        options.years
    );
    const metrics: ImpactMetric[] = [];

    function emit<T>(
        specs: Spec<T>[],
        rows: T[] | null,
        scope: Slice,
        cohort: Slice,
        what: string,
        missing: string
    ) {
        for (const spec of specs) {
            const computed: Computed =
                rows === null
                    ? { value: null, n: 0, reason: missing }
                    : spec.compute(rows, context);
            metrics.push({
                id: [spec.key, scope.id, cohort.id].filter(Boolean).join("."),
                value: computed.value,
                unit: spec.unit,
                n: computed.n,
                definition:
                    `${spec.definition} Scope: ${scope.label}. ` +
                    `Cohort: ${what} ${cohort.label}. Cut-off: ${asOf}.`,
                status: computed.value === null ? "notComputable" : "ok",
                ...(computed.reason ? { reason: computed.reason } : {}),
                metric: spec.key,
                scope: scope.id,
                cohort: cohort.id || "all",
            });
        }
    }

    for (const scope of scopes) {
        const tasksInScope = records.filter(scope.match);
        const claimsInScope = claims?.filter(scope.match) ?? null;
        scope.tasks = tasksInScope.length;
        scope.claims = claimsInScope?.length ?? null;
        for (const cohort of cohorts) {
            const always = scope.always && cohort.always;
            const tasks = tasksInScope.filter(cohort.match);
            const claimRows = claimsInScope?.filter(cohort.match) ?? null;
            if (scope.id === "all") {
                cohort.tasks = tasks.length;
                cohort.claims = claimRows?.length ?? null;
            }
            if (tasks.length > 0 || always) {
                emit(SPECS, tasks, scope, cohort, "tasks", "");
            }
            if ((claimRows?.length ?? 0) > 0 || always) {
                emit(
                    CLAIM_SPECS,
                    claimRows,
                    scope,
                    cohort,
                    "claims",
                    CLAIMS_NOT_EXPORTED
                );
            }
        }
    }

    const describe = ({ id, label, tasks, claims: claimTotal }: Slice) => ({
        id: id || "all",
        label,
        tasks,
        claims: claimTotal,
    });
    return {
        asOf,
        metrics,
        scopes: scopes.map(describe),
        cohorts: cohorts.map(describe),
    };
}

/** The base metric keys, for documentation and tests. */
export const METRIC_KEYS: ReadonlyArray<{
    key: string;
    unit: MetricUnit;
    definition: string;
}> = [...SPECS, ...CLAIM_SPECS].map(({ key, unit, definition }) => ({
    key,
    unit,
    definition,
}));
