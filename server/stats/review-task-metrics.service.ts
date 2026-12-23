import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import {
    buildImpactReport,
    ClaimReviewInput,
    HistoryRowInput,
    ImpactReport,
    ImpactReportInput,
    isRecord,
    REVIEW_TASK_TARGET_MODELS,
    ReviewTaskInput,
    TargetInput,
} from "../../lib/review-task-metrics";
import {
    ClaimReview,
    ClaimReviewDocument,
} from "../claim-review/schemas/claim-review.schema";
import { Claim, ClaimDocument } from "../claim/mongo/schemas/claim.schema";
import { History, HistoryDocument } from "../history/schema/history.schema";
import {
    ReviewTask,
    ReviewTaskDocument,
} from "../review-task/schemas/review-task.schema";
import type { ReviewTaskMetricsQueryDto } from "./dto/review-task-metrics.dto";

/** How long the rows read from the database are reused. */
export const REVIEW_TASK_METRICS_TTL_MS = 10 * 60 * 1000;
/**
 * Reports kept per read, one per distinct cut-off and policy asked for. Few,
 * because a report is large: one metric per scope and cohort.
 */
export const REVIEW_TASK_METRICS_MAX_REPORTS = 4;

/**
 * The aggregate part of the impact report. `records` (one row per task, with
 * the pseudonymous tokens of the people who worked on it) is left out on
 * purpose: it never leaves the server.
 */
export type ReviewTaskMetricsReport = Pick<
    ImpactReport,
    "asOf" | "metrics" | "scopes" | "cohorts" | "reconciliation" | "counts"
>;

// Exactly the fields lib/review-task-metrics/types.ts lists as read. A
// history row's `details.after` is a copy of the whole review form, so
// leaving the rest out is most of the saving.
const REVIEW_TASK_FIELDS = {
    data_hash: 1,
    nameSpace: 1,
    reportModel: 1,
    reviewTaskType: 1,
    target: 1,
    createdAt: 1,
    updatedAt: 1,
    "machine.value": 1,
    "machine.context.reviewData.usersId": 1,
    "machine.context.reviewData.crossCheckerId": 1,
    "machine.context.reviewData.reviewerId": 1,
    "machine.context.reviewData.classification": 1,
    "machine.context.reviewData.summary": 1,
    "machine.context.reviewData.report": 1,
    "machine.context.reviewData.visualEditor": 1,
} as const;

const HISTORY_FIELDS = {
    targetId: 1,
    targetModel: 1,
    type: 1,
    user: 1,
    date: 1,
    createdAt: 1,
    "details.after.value": 1,
    "details.after.usersId": 1,
    "details.after.crossCheckerId": 1,
    "details.after.reviewerId": 1,
    "details.before.value": 1,
    "details.before.usersId": 1,
} as const;

const CLAIM_REVIEW_FIELDS = {
    data_hash: 1,
    date: 1,
    createdAt: 1,
    isPublished: 1,
    isHidden: 1,
    isDeleted: 1,
} as const;

const CLAIM_FIELDS = {
    nameSpace: 1,
    createdAt: 1,
    isHidden: 1,
    isDeleted: 1,
} as const;

/**
 * The library only asks whether the review form holds anything, so the text
 * of the report and the editor document are not kept in memory with the rows.
 */
function withoutReviewText(task: ReviewTaskInput): ReviewTaskInput {
    const reviewData = task.machine?.context?.reviewData;
    if (!isRecord(reviewData)) {
        return task;
    }
    const { summary, report, visualEditor } = reviewData;
    const slim = { ...reviewData };
    if (typeof summary === "string") {
        slim.summary = summary.slice(0, 1);
    }
    if (typeof report === "string") {
        slim.report = report.slice(0, 1);
    }
    if (visualEditor !== undefined && visualEditor !== null) {
        slim.visualEditor = true;
    }
    return {
        ...task,
        machine: { ...task.machine, context: { reviewData: slim } },
    };
}

/**
 * The same report with only the metrics of one scope and/or one cohort.
 * `scopes` and `cohorts` stay whole, so a caller can see which ids exist; an
 * id that matches nothing gives an empty `metrics`.
 */
export function selectMetrics(
    report: ReviewTaskMetricsReport,
    { scope, cohort }: { scope?: string; cohort?: string }
): ReviewTaskMetricsReport {
    if (scope === undefined && cohort === undefined) {
        return report;
    }
    return {
        ...report,
        metrics: report.metrics.filter(
            (metric) =>
                (scope === undefined || metric.scope === scope) &&
                (cohort === undefined || metric.cohort === cohort)
        ),
    };
}

interface Snapshot {
    /** Taken before the first read: every row written by then is in it. */
    readAtMs: number;
    input: Promise<ImpactReportInput>;
    reports: Map<string, ReviewTaskMetricsReport>;
}

/**
 * Live source for the review-task metrics of #2489: reads the rows
 * `buildImpactReport` needs and returns its aggregates.
 *
 * A singleton, so the cache is shared by every request of this process. The
 * database is read at most once per REVIEW_TASK_METRICS_TTL_MS whatever the
 * query: a report for another cut-off is computed from the rows already read.
 *
 * Mongo only (`histories`, `reviewtasks` and `claimreviews` have no Postgres
 * port yet); it moves with the stats module.
 */
@Injectable()
export class ReviewTaskMetricsService {
    private snapshot: Snapshot | null = null;

    constructor(
        @InjectModel(ReviewTask.name)
        private readonly reviewTaskModel: Model<ReviewTaskDocument>,
        @InjectModel(History.name)
        private readonly historyModel: Model<HistoryDocument>,
        @InjectModel(ClaimReview.name)
        private readonly claimReviewModel: Model<ClaimReviewDocument>,
        @InjectModel(Claim.name)
        private readonly claimModel: Model<ClaimDocument>
    ) {}

    async getMetrics(
        query: ReviewTaskMetricsQueryDto = {}
    ): Promise<ReviewTaskMetricsReport> {
        const snapshot = this.currentSnapshot();
        const input = await snapshot.input;
        // Nothing is known after the read, so "now" and any later cut-off
        // are the read itself.
        const asOfMs = Math.min(
            query.asOf ?? snapshot.readAtMs,
            snapshot.readAtMs
        );
        const publishedAtPolicy = query.publishedAtPolicy ?? "first";
        const key = `${asOfMs}:${publishedAtPolicy}`;

        const cached = snapshot.reports.get(key);
        if (cached) {
            return cached;
        }
        const { asOf, metrics, scopes, cohorts, reconciliation, counts } =
            buildImpactReport(input, {
                asOfMs,
                snapshotAtMs: snapshot.readAtMs,
                publishedAtPolicy,
            });
        const report = {
            asOf,
            metrics,
            scopes,
            cohorts,
            reconciliation,
            counts,
        };
        if (snapshot.reports.size >= REVIEW_TASK_METRICS_MAX_REPORTS) {
            // A Map iterates in insertion order: the first key is the oldest.
            snapshot.reports.delete(snapshot.reports.keys().next().value);
        }
        snapshot.reports.set(key, report);
        return report;
    }

    private currentSnapshot(): Snapshot {
        const now = Date.now();
        if (
            this.snapshot &&
            now - this.snapshot.readAtMs < REVIEW_TASK_METRICS_TTL_MS
        ) {
            return this.snapshot;
        }
        // Stored before it resolves, so requests that arrive during the read
        // wait for it instead of starting their own.
        const snapshot: Snapshot = {
            readAtMs: now,
            input: this.read(),
            reports: new Map(),
        };
        this.snapshot = snapshot;
        snapshot.input.catch(() => {
            // A failed read is not kept: the next request tries again.
            if (this.snapshot === snapshot) {
                this.snapshot = null;
            }
        });
        return snapshot;
    }

    /**
     * Aggregations rather than `find`: the query middleware of these schemas
     * does not run on them. On `find`, ClaimReview populates `report` for
     * every row and the soft-delete plugin hides deleted claims and reviews,
     * which the report counts.
     */
    private async read(): Promise<ImpactReportInput> {
        const [reviewTasks, histories, claimReviews, claims] =
            await Promise.all([
                this.reviewTaskModel.aggregate<ReviewTaskInput>([
                    { $project: REVIEW_TASK_FIELDS },
                ]),
                this.historyModel.aggregate<HistoryRowInput>([
                    {
                        $match: {
                            targetModel: {
                                $in: [...REVIEW_TASK_TARGET_MODELS],
                            },
                        },
                    },
                    { $project: HISTORY_FIELDS },
                ]),
                this.claimReviewModel.aggregate<ClaimReviewInput>([
                    { $project: CLAIM_REVIEW_FIELDS },
                ]),
                this.claimModel.aggregate<TargetInput>([
                    { $project: CLAIM_FIELDS },
                ]),
            ]);
        return {
            reviewTasks: reviewTasks.map(withoutReviewText),
            histories,
            claimReviews,
            claims,
        };
    }
}
