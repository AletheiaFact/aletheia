/**
 * One call from exported rows to the impact report: task records, named
 * metrics and the reconciliation of the July 2026 figures. Pure: reading
 * files and writing the result is the caller's job
 * (`scripts/impact-report.ts`).
 */
import {
    aggregateMetrics,
    AggregateOptions,
    ImpactMetric,
    MetricSlice,
} from "./aggregate";
import { buildClaimRecord, ClaimRecord } from "./claims";
import type { NamespaceTypeMap } from "./namespace";
import { toIdString, toIso } from "./normalize";
import {
    ExpectedClaim,
    JULY_2026_CLAIMS,
    JULY_2026_SECONDARY_CLAIMS,
    parseAsOf,
    reconcileClaims,
    ReconciliationResult,
} from "./reconcile";
import {
    buildTaskMetrics,
    createSequentialPseudonymizer,
    Pseudonymize,
    TaskMetricsRecord,
} from "./task-metrics";
import { REVIEW_TASK_TARGET_MODELS } from "./timeline";
import type { PublishedAtPolicy } from "./timestamps";
import type {
    ClaimReviewInput,
    HistoryRowInput,
    ReviewTaskInput,
    TargetInput,
} from "./types";

export interface ImpactReportInput {
    reviewTasks: ReviewTaskInput[];
    /** `histories` rows of any target model; only review-task rows are used. */
    histories: HistoryRowInput[];
    claimReviews: ClaimReviewInput[];
    /** `claims` rows. Leave out when the collection was not exported. */
    claims?: TargetInput[] | null;
}

export interface ImpactReportOptions {
    /** The cut-off of the report: nothing after this instant is counted. */
    asOfMs: number;
    /** When the rows were read from the database. Defaults to the cut-off. */
    snapshotAtMs?: number;
    namespaceMap?: NamespaceTypeMap;
    useDefaultNamespaceRules?: boolean;
    publishedAtPolicy?: PublishedAtPolicy;
    pseudonymize?: Pseudonymize;
    aggregate?: Pick<AggregateOptions, "years" | "cohorts" | "minPeopleForShare">;
    /** Quoted figures to test. Default: the July 2026 analysis. */
    expectedClaims?: ExpectedClaim[];
}

export interface ImpactReportCounts {
    reviewTasks: number;
    reviewTaskHistoryRows: number;
    /** History rows of another target model (e.g. `ClaimReview`). */
    otherHistoryRows: number;
    /** Review-task history rows whose task is not in the export. */
    orphanHistoryRows: number;
    claimReviews: number;
    /** Claim reviews whose `data_hash` matches no exported task. */
    claimReviewsWithoutTask: number;
    claims: number | null;
    tasksSkipped: Record<string, number>;
    claimsSkipped: Record<string, number>;
}

export interface ImpactReport {
    asOf: string;
    metrics: ImpactMetric[];
    scopes: MetricSlice[];
    cohorts: MetricSlice[];
    /**
     * Each quoted figure against the metric computed at the figure's own
     * cut-off, so a later export does not make an old figure look wrong.
     */
    reconciliation: ReconciliationResult[];
    records: TaskMetricsRecord[];
    counts: ImpactReportCounts;
}

interface Grouped {
    historyByTask: Map<string, HistoryRowInput[]>;
    reviewsByHash: Map<string, ClaimReviewInput[]>;
    claimById: Map<string, TargetInput>;
    otherHistoryRows: number;
    reviewTaskHistoryRows: number;
}

const push = <T>(map: Map<string, T[]>, key: string, value: T) => {
    const list = map.get(key);
    if (list) {
        list.push(value);
    } else {
        map.set(key, [value]);
    }
};

function group(input: ImpactReportInput): Grouped {
    const historyByTask = new Map<string, HistoryRowInput[]>();
    let otherHistoryRows = 0;
    let reviewTaskHistoryRows = 0;
    for (const row of input.histories) {
        const targetId = toIdString(row.targetId);
        if (
            !targetId ||
            !REVIEW_TASK_TARGET_MODELS.includes(String(row.targetModel))
        ) {
            otherHistoryRows++;
            continue;
        }
        reviewTaskHistoryRows++;
        push(historyByTask, targetId, row);
    }
    const reviewsByHash = new Map<string, ClaimReviewInput[]>();
    for (const review of input.claimReviews) {
        if (typeof review.data_hash === "string" && review.data_hash) {
            push(reviewsByHash, review.data_hash, review);
        }
    }
    const claimById = new Map<string, TargetInput>();
    for (const claim of input.claims ?? []) {
        const id = toIdString(claim._id);
        if (id) {
            claimById.set(id, claim);
        }
    }
    return {
        historyByTask,
        reviewsByHash,
        claimById,
        otherHistoryRows,
        reviewTaskHistoryRows,
    };
}

const count = (tally: Record<string, number>, key: string) => {
    tally[key] = (tally[key] ?? 0) + 1;
};

function compute(
    input: ImpactReportInput,
    grouped: Grouped,
    options: ImpactReportOptions,
    asOfMs: number
) {
    // One pseudonymizer for the whole run, so a person is one token across
    // tasks; a fresh one per cut-off, so tokens never join two runs.
    const pseudonymize =
        options.pseudonymize ?? createSequentialPseudonymizer();
    const shared = {
        asOfMs,
        namespaceMap: options.namespaceMap,
        useDefaultNamespaceRules: options.useDefaultNamespaceRules,
    };
    const records: TaskMetricsRecord[] = [];
    const tasksSkipped: Record<string, number> = {};
    for (const task of input.reviewTasks) {
        const taskId = toIdString(task._id);
        const targetId = toIdString(task.target);
        const result = buildTaskMetrics(
            {
                task,
                historyRows: (taskId && grouped.historyByTask.get(taskId)) || [],
                claimReviews:
                    (typeof task.data_hash === "string" &&
                        grouped.reviewsByHash.get(task.data_hash)) ||
                    [],
                target: (targetId && grouped.claimById.get(targetId)) || null,
            },
            {
                ...shared,
                snapshotAtMs: options.snapshotAtMs ?? options.asOfMs,
                publishedAtPolicy: options.publishedAtPolicy,
                pseudonymize,
            }
        );
        if (result.record) {
            records.push(result.record);
        } else {
            count(tasksSkipped, result.skipped);
        }
    }

    let claims: ClaimRecord[] | null = null;
    const claimsSkipped: Record<string, number> = {};
    if (input.claims) {
        claims = [];
        for (const claim of input.claims) {
            const result = buildClaimRecord(claim, shared);
            if (result.record) {
                claims.push(result.record);
            } else {
                count(claimsSkipped, result.skipped);
            }
        }
    }
    const aggregated = aggregateMetrics(records, {
        ...options.aggregate,
        asOfMs,
        claims,
    });
    return { records, aggregated, tasksSkipped, claimsSkipped };
}

export function buildImpactReport(
    input: ImpactReportInput,
    options: ImpactReportOptions
): ImpactReport {
    const grouped = group(input);
    const main = compute(input, grouped, options, options.asOfMs);

    const expected = options.expectedClaims ?? [
        ...JULY_2026_CLAIMS,
        ...JULY_2026_SECONDARY_CLAIMS,
    ];
    const metricsAt = new Map<number, ImpactMetric[]>([
        [options.asOfMs, main.aggregated.metrics],
    ]);
    const reconciliation = expected.map((claim) => {
        const claimAsOfMs = parseAsOf(claim.asOf);
        // A figure dated after the export cannot be tested at its own date.
        const cutOff =
            claimAsOfMs === null || claimAsOfMs > options.asOfMs
                ? options.asOfMs
                : claimAsOfMs;
        let metrics = metricsAt.get(cutOff);
        if (!metrics) {
            metrics = compute(input, grouped, options, cutOff).aggregated
                .metrics;
            metricsAt.set(cutOff, metrics);
        }
        const [result] = reconcileClaims([claim], metrics);
        return cutOff === claimAsOfMs
            ? result
            : {
                  ...result,
                  note: `${result.note} Tested at ${toIso(
                      cutOff
                  )}, not at the figure's own date.`.trim(),
              };
    });

    const taskIds = new Set(
        input.reviewTasks.map((task) => toIdString(task._id))
    );
    const taskHashes = new Set(input.reviewTasks.map((task) => task.data_hash));
    let orphanHistoryRows = 0;
    for (const [taskId, rows] of grouped.historyByTask) {
        if (!taskIds.has(taskId)) {
            orphanHistoryRows += rows.length;
        }
    }

    return {
        asOf: main.aggregated.asOf,
        metrics: main.aggregated.metrics,
        scopes: main.aggregated.scopes,
        cohorts: main.aggregated.cohorts,
        reconciliation,
        records: main.records,
        counts: {
            reviewTasks: input.reviewTasks.length,
            reviewTaskHistoryRows: grouped.reviewTaskHistoryRows,
            otherHistoryRows: grouped.otherHistoryRows,
            orphanHistoryRows,
            claimReviews: input.claimReviews.length,
            claimReviewsWithoutTask: input.claimReviews.filter(
                (review) => !taskHashes.has(review.data_hash)
            ).length,
            claims: input.claims ? input.claims.length : null,
            tasksSkipped: main.tasksSkipped,
            claimsSkipped: main.claimsSkipped,
        },
    };
}
