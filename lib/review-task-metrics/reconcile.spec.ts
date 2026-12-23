import { aggregateMetrics, ImpactMetric } from "./aggregate";
import {
    JULY_2026_CLAIMS,
    JULY_2026_SECONDARY_CLAIMS,
    parseAsOf,
    reconcileClaims,
} from "./reconcile";

const metric = (
    id: string,
    value: number | null,
    extra: Partial<ImpactMetric> = {}
): ImpactMetric => ({
    id,
    value,
    unit: "tasks",
    n: 10,
    definition: "",
    status: value === null ? "notComputable" : "ok",
    metric: id,
    scope: "core",
    cohort: "all",
    ...extra,
});
const claim = {
    id: "c",
    statement: "443 review tasks have history",
    expected: 443,
    tolerance: 0,
    metricId: "tasks.withHistory.core",
    alternateMetricIds: ["tasks.withHistory.all"],
    asOf: "2026-07-03",
    source: "an issue",
};

describe("reconcileClaims", () => {
    it("reproduced: the stated definition gives the figure", () => {
        const [result] = reconcileClaims(
            [claim],
            [
                metric("tasks.withHistory.core", 443),
                metric("tasks.withHistory.all", 600),
            ]
        );

        expect(result).toMatchObject({
            status: "reproduced",
            metricId: "tasks.withHistory.core",
            computed: 443,
            delta: 0,
            note: "Reproduced under the stated definition.",
        });
    });

    it("reproduced under another definition: says which one, and what the stated one gives", () => {
        const [result] = reconcileClaims(
            [claim],
            [
                metric("tasks.withHistory.core", 380),
                metric("tasks.withHistory.all", 443),
            ]
        );

        expect(result).toMatchObject({
            status: "reproduced",
            metricId: "tasks.withHistory.all",
            computed: 443,
        });
        expect(result.note).toBe(
            "Not reproduced under the stated definition (tasks.withHistory.core = 380); reproduced as tasks.withHistory.all."
        );
    });

    it("corrected: gives the value of the stated definition", () => {
        const [result] = reconcileClaims(
            [claim],
            [
                metric("tasks.withHistory.core", 451),
                metric("tasks.withHistory.all", 600),
            ]
        );

        expect(result).toMatchObject({
            status: "corrected",
            metricId: "tasks.withHistory.core",
            computed: 451,
            delta: 8,
        });
        expect(result.candidates).toEqual([
            {
                metricId: "tasks.withHistory.core",
                value: 451,
                n: 10,
                delta: 8,
                matches: false,
            },
            {
                metricId: "tasks.withHistory.all",
                value: 600,
                n: 10,
                delta: 157,
                matches: false,
            },
        ]);
    });

    it("applies the tolerance on both sides", () => {
        const approx = {
            ...claim,
            expected: 66,
            tolerance: 0.5,
            alternateMetricIds: [],
        };
        const status = (value: number) =>
            reconcileClaims([approx], [metric(claim.metricId, value)])[0]
                .status;

        expect([65.5, 66.5, 66].map(status)).toEqual([
            "reproduced",
            "reproduced",
            "reproduced",
        ]);
        expect([65.49, 66.51].map(status)).toEqual(["corrected", "corrected"]);
    });

    it("not computable: the metric has no value, or is not there", () => {
        const [noValue] = reconcileClaims(
            [claim],
            [metric("tasks.withHistory.core", null, { reason: "no task" })]
        );
        const [missing] = reconcileClaims([claim], []);

        expect(noValue).toMatchObject({
            status: "notComputable",
            computed: null,
            note: "Not computable: no task.",
        });
        expect(missing).toMatchObject({
            status: "notComputable",
            note: "Not computable: the metric is not in this data set.",
        });
    });
});

describe("the July 2026 figures", () => {
    const claims = [...JULY_2026_CLAIMS, ...JULY_2026_SECONDARY_CLAIMS];

    it("seeds 443, 231 and 66 h as claims to test, as of 2026-07-03", () => {
        expect(
            JULY_2026_CLAIMS.map((seed) => [
                seed.expected,
                seed.metricId,
                seed.asOf,
            ])
        ).toEqual([
            [443, "tasks.withHistory.core", "2026-07-03"],
            [231, "tasks.withHistoryAndPublicReview.core", "2026-07-03"],
            [66, "stage.approvalToPublication.medianHours.core", "2026-07-03"],
        ]);
    });

    it("every seeded claim points at metrics the aggregator emits, even with no data", () => {
        const ids = new Set(
            aggregateMetrics([], {
                asOfMs: parseAsOf("2026-07-03")!,
                years: { from: 2024, to: 2026 },
            }).metrics.map((entry) => entry.id)
        );

        for (const seed of claims) {
            for (const id of [
                seed.metricId,
                ...(seed.alternateMetricIds ?? []),
            ]) {
                expect(ids, `${seed.id} → ${id}`).toContain(id);
            }
        }
        expect(new Set(claims.map((seed) => seed.id)).size).toBe(claims.length);
    });

    it("with no data, none of them is reproduced", () => {
        const { metrics } = aggregateMetrics([], {
            asOfMs: parseAsOf("2026-07-03")!,
            years: { from: 2024, to: 2026 },
        });

        for (const result of reconcileClaims(claims, metrics)) {
            expect(result.status).not.toBe("reproduced");
        }
    });
});

describe("parseAsOf", () => {
    it("a bare date is the end of that UTC day; a timestamp is itself", () => {
        expect(parseAsOf("2026-07-03")).toBe(
            Date.parse("2026-07-03T23:59:59.999Z")
        );
        expect(parseAsOf("2026-07-03T12:00:00-03:00")).toBe(
            Date.parse("2026-07-03T15:00:00Z")
        );
        expect(parseAsOf("July 3rd")).toBeNull();
        expect(parseAsOf("2026-13-45")).toBeNull();
    });
});
