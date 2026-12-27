/**
 * Checks figures quoted elsewhere (an issue, a report, a slide) against the
 * metrics computed from data. A quoted figure is a claim to test, never a
 * value to copy: it comes back `reproduced`, `corrected` (with the computed
 * value) or `notComputable`.
 */
import type { ImpactMetric } from "./aggregate";

export interface ExpectedClaim {
    id: string;
    /** The figure as it was stated, in plain words. */
    statement: string;
    expected: number;
    /** Largest absolute difference that still counts as the same figure. */
    tolerance: number;
    /** The metric that matches the statement's own wording. */
    metricId: string;
    /**
     * Other definitions the statement could have meant. If the primary
     * metric does not reproduce the figure and one of these does, the claim
     * is reproduced under that definition and the result says which.
     */
    alternateMetricIds?: string[];
    /** The cut-off the figure was computed at (`YYYY-MM-DD` or ISO). */
    asOf: string;
    /** Where the figure is stated. */
    source: string;
}

export interface ClaimCandidate {
    metricId: string;
    value: number | null;
    n: number | null;
    /** null when the metric is missing or not computable. */
    delta: number | null;
    matches: boolean;
}

export interface ReconciliationResult {
    id: string;
    statement: string;
    source: string;
    asOf: string;
    expected: number;
    tolerance: number;
    status: "reproduced" | "corrected" | "notComputable";
    /** The metric the verdict rests on. */
    metricId: string;
    /** That metric's value: what a document should print. */
    computed: number | null;
    n: number | null;
    delta: number | null;
    note: string;
    candidates: ClaimCandidate[];
}

export function reconcileClaims(
    claims: ExpectedClaim[],
    metrics: ImpactMetric[]
): ReconciliationResult[] {
    const byId = new Map(metrics.map((metric) => [metric.id, metric]));

    return claims.map((claim) => {
        const candidates = [
            claim.metricId,
            ...(claim.alternateMetricIds ?? []),
        ].map((metricId): ClaimCandidate => {
            const metric = byId.get(metricId);
            const value = metric?.value ?? null;
            const delta = value === null ? null : value - claim.expected;
            return {
                metricId,
                value,
                n: metric?.n ?? null,
                delta,
                matches: delta !== null && Math.abs(delta) <= claim.tolerance,
            };
        });
        const [primary] = candidates;
        const match = candidates.find((candidate) => candidate.matches);
        const base = {
            id: claim.id,
            statement: claim.statement,
            source: claim.source,
            asOf: claim.asOf,
            expected: claim.expected,
            tolerance: claim.tolerance,
            candidates,
        };

        if (match) {
            return {
                ...base,
                status: "reproduced",
                metricId: match.metricId,
                computed: match.value,
                n: match.n,
                delta: match.delta,
                note:
                    match === primary
                        ? "Reproduced under the stated definition."
                        : `Not reproduced under the stated definition (${primary.metricId} = ` +
                          `${
                              primary.value ?? "not computable"
                          }); reproduced as ${match.metricId}.`,
            };
        }
        const computed = candidates.find(
            (candidate) => candidate.value !== null
        );
        if (!computed) {
            const reason = byId.get(claim.metricId)?.reason;
            return {
                ...base,
                status: "notComputable",
                metricId: claim.metricId,
                computed: null,
                n: null,
                delta: null,
                note: byId.has(claim.metricId)
                    ? `Not computable: ${reason ?? "no value"}.`
                    : "Not computable: the metric is not in this data set.",
            };
        }
        return {
            ...base,
            status: "corrected",
            metricId: computed.metricId,
            computed: computed.value,
            n: computed.n,
            delta: computed.delta,
            note:
                `The data gives ${computed.value} (${computed.metricId}), not ` +
                `${claim.expected} ± ${claim.tolerance}. No listed definition reproduces the figure.`,
        };
    });
}

const ANALYSIS_DATE = "2026-07-03";

/**
 * The three headline figures of the July 2026 fact-checking cycle analysis,
 * as GitHub issues state them. The issues say "production numbers are
 * namespace `main` unless noted", so `core` is the stated definition and
 * the all-namespace reading is an alternate.
 */
export const JULY_2026_CLAIMS: ExpectedClaim[] = [
    {
        id: "tasks-with-history",
        statement: "443 review tasks have history",
        expected: 443,
        tolerance: 0,
        metricId: "tasks.withHistory.core",
        alternateMetricIds: ["tasks.withHistory.all"],
        asOf: ANALYSIS_DATE,
        source: "aletheiafact/aletheia#2489 (Impact), #2493 (Finding)",
    },
    {
        id: "tasks-with-public-review",
        statement: "231 of the 443 tasks with history have a claim review",
        expected: 231,
        tolerance: 0,
        metricId: "tasks.withHistoryAndPublicReview.core",
        alternateMetricIds: [
            "tasks.withHistoryAndPublicReview.all",
            "tasks.withHistoryAndAnyReview.core",
            "tasks.withHistoryAndAnyReview.all",
            "tasks.withPublicReview.core",
            "tasks.withPublicReview.all",
        ],
        asOf: ANALYSIS_DATE,
        source: "aletheiafact/aletheia#2493 (Finding), #2489 (Impact)",
    },
    {
        id: "approval-to-publication-median-main",
        statement: "approval → publication takes a median of ~66 h in `main`",
        expected: 66,
        // "~66 h": anything that rounds to 66.
        tolerance: 0.5,
        metricId: "stage.approvalToPublication.medianHours.core",
        alternateMetricIds: ["stage.submitted.medianHours.core"],
        asOf: ANALYSIS_DATE,
        source: "aletheiafact/aletheia#2499 (Finding), #2490 (Problem statement)",
    },
];

/**
 * Six more figures from the same analysis. Their wording leaves the
 * definition open (which namespaces, tasks or claims, rows or tasks), so
 * each lists every reading the data can test.
 */
export const JULY_2026_SECONDARY_CLAIMS: ExpectedClaim[] = [
    {
        id: "approval-to-publication-median-all",
        statement:
            "approval → publication takes a median of ~48 h with every namespace",
        expected: 48,
        tolerance: 0.5,
        metricId: "stage.approvalToPublication.medianHours.all",
        alternateMetricIds: ["stage.submitted.medianHours.all"],
        asOf: ANALYSIS_DATE,
        source: "aletheiafact/aletheia#2499 (Finding)",
    },
    {
        id: "internal-published-to-public-review-gap",
        statement:
            "the internal `published` state precedes the claim review by ~12 median days",
        expected: 12,
        tolerance: 0.5,
        metricId: "gap.internalPublishedToPublicReview.medianDays.core",
        alternateMetricIds: [
            "gap.internalPublishedToPublicReview.medianDays.all",
            "diagnostic.typePublishedToPublicReview.medianDays.core",
            "diagnostic.typePublishedToPublicReview.medianDays.all",
        ],
        asOf: ANALYSIS_DATE,
        source: "aletheiafact/aletheia#2493 (Finding)",
    },
    {
        id: "open-tasks",
        statement: "~215 review tasks are open",
        expected: 215,
        // The issues also say "217 backlog" for the same set.
        tolerance: 2,
        metricId: "backlog.open.all",
        alternateMetricIds: [
            "backlog.openIncludingRequests.all",
            "backlog.open.core",
        ],
        asOf: ANALYSIS_DATE,
        source: "aletheiafact/aletheia#2494 (Finding), #2490 (Solution hypothesis)",
    },
    {
        id: "claims-2024-test-or-workshop-share",
        statement:
            "57% of 2024 claims (68 of 119) are `test-environment` or workshop",
        expected: 0.57,
        // 68 / 119 = 0.5714; "57%" is anything that rounds to it.
        tolerance: 0.005,
        metricId: "claims.testOrWorkshopShare.all.y2024",
        alternateMetricIds: ["tasks.testOrWorkshopShare.all.y2024"],
        asOf: ANALYSIS_DATE,
        source: "aletheiafact/aletheia#2491 (Finding), #2489 (Problem statement)",
    },
    {
        id: "fact-checkers-all-time",
        statement: "122 all-time fact-checkers",
        expected: 122,
        tolerance: 0,
        metricId: "contributors.actors.total.core",
        alternateMetricIds: [
            "contributors.actors.total.all",
            "contributors.assignees.total.core",
            "contributors.assignees.total.all",
        ],
        asOf: ANALYSIS_DATE,
        source: "aletheiafact/aletheia#2490 (Impact)",
    },
    {
        id: "fact-checkers-one-off",
        statement: "48 of the 122 fact-checkers did exactly one activity",
        expected: 48,
        tolerance: 0,
        metricId: "contributors.actors.oneOff.core",
        alternateMetricIds: [
            "contributors.actors.oneOff.all",
            "contributors.actors.oneTask.core",
            "contributors.actors.oneTask.all",
            "contributors.assignees.oneOff.core",
            "contributors.assignees.oneOff.all",
        ],
        asOf: ANALYSIS_DATE,
        source: "aletheiafact/aletheia#2490 (Impact, Problem statement)",
    },
];

/**
 * The instant a cut-off names. A bare date means the end of that UTC day:
 * the analysis is dated, not timed, so the whole day is included.
 */
export function parseAsOf(value: string): number | null {
    const ms = /^\d{4}-\d{2}-\d{2}$/.test(value)
        ? Date.parse(`${value}T23:59:59.999Z`)
        : Date.parse(value);
    return Number.isFinite(ms) ? ms : null;
}
