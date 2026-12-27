import { aggregateMetrics, ImpactMetric, METRIC_KEYS } from "./aggregate";
import { claim, inNamespace, record } from "./fixtures/records";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const asOfMs = Date.parse("2026-07-03T23:59:59.999Z");

function run(records: Parameters<typeof aggregateMetrics>[0], options = {}) {
    const result = aggregateMetrics(records, { asOfMs, ...options });
    const byId = new Map(result.metrics.map((metric) => [metric.id, metric]));
    const get = (id: string): ImpactMetric => {
        const metric = byId.get(id);
        if (!metric) {
            throw new Error(`no metric ${id}`);
        }
        return metric;
    };
    return {
        ...result,
        get,
        value: (id: string) => get(id).value,
        has: (id: string) => byId.has(id),
    };
}

describe("aggregateMetrics: ids", () => {
    it("with no data at all, every metric exists for the fixed scopes and is null or zero", () => {
        const { metrics, scopes, cohorts } = run([]);
        const fixedScopes = [
            "all",
            "core",
            "nonCore",
            "type.hub",
            "type.workshop",
            "type.test",
            "type.event",
            "type.unclassified",
        ];

        expect(scopes.map((scope) => scope.id)).toEqual(fixedScopes);
        expect(cohorts.map((cohort) => cohort.id)).toEqual([
            "all",
            "y2025_2026",
        ]);
        expect(metrics).toHaveLength(
            METRIC_KEYS.length * fixedScopes.length * 2
        );
        expect(new Set(metrics.map((metric) => metric.id)).size).toBe(
            metrics.length
        );
        for (const metric of metrics) {
            expect(metric.id).toMatch(/^[A-Za-z0-9_.-]+$/);
            expect(metric.definition).toContain(
                "Cut-off: 2026-07-03T23:59:59.999Z"
            );
            expect([0, null]).toContain(metric.value);
            expect(metric.status === "notComputable").toBe(
                metric.value === null
            );
            expect(
                metric.value === null ? typeof metric.reason : "string"
            ).toBe("string");
        }
    });

    it("builds the id from metric, scope and cohort", () => {
        const { get } = run([record()]);

        expect(get("tasks.withHistory.core")).toMatchObject({
            metric: "tasks.withHistory",
            scope: "core",
            cohort: "all",
            unit: "tasks",
        });
        expect(
            get("stage.approvalToPublication.medianHours.core.y2025")
        ).toMatchObject({
            metric: "stage.approvalToPublication.medianHours",
            scope: "core",
            cohort: "y2025",
            unit: "hours",
        });
        expect(get("tasks.total.ns.main.y2025_2026").value).toBe(1);
    });

    it("adds a scope per namespace and a cohort per year only where there is data", () => {
        const { has, scopes, cohorts } = run([
            record({ cohortYear: 2023 }),
            record({
                ...inNamespace("ufsc jornalismo", "hub"),
                cohortYear: 2025,
            }),
        ]);

        expect(scopes.slice(8)).toEqual([
            {
                id: "ns.main",
                label: "namespace `main`",
                tasks: 1,
                claims: null,
            },
            {
                id: "ns.ufsc_jornalismo",
                label: "namespace `ufsc jornalismo`",
                tasks: 1,
                claims: null,
            },
        ]);
        expect(cohorts.map((cohort) => [cohort.id, cohort.tasks])).toEqual([
            ["all", 2],
            ["y2023", 1],
            ["y2024", 0],
            ["y2025", 1],
            ["y2025_2026", 1],
        ]);
        expect(has("tasks.total.all.y2024")).toBe(false);
        expect(has("tasks.total.ns.main.y2025")).toBe(false);
        expect(has("tasks.total.type.hub.y2025")).toBe(true);
        expect(has("tasks.total.type.event")).toBe(true);
    });

    it("forced years exist whatever the data", () => {
        const { get, has } = run([], { years: { from: 2024, to: 2026 } });

        expect(get("tasks.total.all.y2024").value).toBe(0);
        expect(has("tasks.total.core.y2026")).toBe(true);
        expect(has("tasks.total.all.y2023")).toBe(false);
    });
});

describe("aggregateMetrics: counts", () => {
    const records = [
        record({
            publishedAt: "2025-06-01T00:00:00.000Z",
            claimReviewCount: 1,
            internalPublishedAt: "2025-06-01T00:00:00.000Z",
        }),
        record({
            claimReviewCount: 1,
            internalPublishedAt: "2025-06-01T00:00:00.000Z",
        }),
        record({
            hasHistory: false,
            historyRows: 0,
            publishedAt: "2025-06-01T00:00:00.000Z",
            claimReviewCount: 2,
        }),
        record({
            ...inNamespace("test-environment", "test"),
            cohortYear: 2024,
            publishedAt: "2024-06-01T00:00:00.000Z",
            claimReviewCount: 1,
        }),
        record({
            ...inNamespace("oficina", "workshop"),
            cohortYear: 2024,
            reportModel: "Request",
            stateAtCutOff: "assignedRequest",
            isOpen: true,
        }),
    ];

    it("counts tasks, history and reviews per scope and cohort", () => {
        const { value, get } = run(records);

        expect(value("tasks.total.all")).toBe(5);
        expect(value("tasks.total.core")).toBe(3);
        expect(value("tasks.total.nonCore")).toBe(2);
        expect(value("tasks.total.type.test")).toBe(1);
        expect(value("tasks.total.ns.oficina")).toBe(1);
        expect(value("tasks.total.all.y2024")).toBe(2);
        expect(value("tasks.total.all.y2025_2026")).toBe(3);
        expect(value("tasks.withHistory.core")).toBe(2);
        expect(value("tasks.withoutHistory.core")).toBe(1);
        expect(value("tasks.withPublicReview.core")).toBe(2);
        expect(value("tasks.withAnyReview.core")).toBe(3);
        expect(get("tasks.withHistoryAndPublicReview.core")).toMatchObject({
            value: 1,
            n: 2,
        });
        expect(value("tasks.withHistoryAndAnyReview.core")).toBe(2);
        expect(value("tasks.withHistoryAndPublicReview.all")).toBe(2);
        expect(value("tasks.internallyPublished.core")).toBe(2);
        // in `published` with no public review: the 2nd; the 3rd has one.
        expect(value("tasks.publishedWithoutPublicReview.core")).toBe(1);
        expect(value("tasks.reportModel.request.all")).toBe(1);
        expect(value("tasks.reportModel.factChecking.all")).toBe(4);
        expect(value("tasks.testOrWorkshop.all.y2024")).toBe(2);
        expect(get("tasks.testOrWorkshopShare.all")).toMatchObject({
            value: 0.4,
            n: 5,
            unit: "ratio",
        });
    });

    it("targetDeleted is not computable without the targets", () => {
        const { get } = run(records);
        const withTargets = run([
            record({ targetDeleted: true }),
            record({ targetDeleted: false }),
            record(),
        ]);

        expect(get("tasks.targetDeleted.all")).toMatchObject({
            value: null,
            status: "notComputable",
            reason: "the targets (claims) were not exported",
        });
        expect(withTargets.get("tasks.targetDeleted.all")).toMatchObject({
            value: 1,
            n: 2,
        });
    });
});

describe("aggregateMetrics: durations", () => {
    it("median, p25 and p75 with their n, in hours and days", () => {
        const { get } = run(
            [10, 20, 60, 66].map((hours) =>
                record({
                    approvalToPublicationMs: hours * HOUR,
                    taskCreatedToPublicReviewMs: hours * DAY,
                })
            )
        );

        expect(
            get("stage.approvalToPublication.medianHours.core")
        ).toMatchObject({ value: 40, n: 4, unit: "hours" });
        expect(get("stage.approvalToPublication.p25Hours.core").value).toBe(
            17.5
        );
        expect(get("stage.approvalToPublication.p75Hours.core").value).toBe(
            61.5
        );
        expect(
            get("cycle.taskCreatedToPublicReview.medianDays.core")
        ).toMatchObject({ value: 40, unit: "days" });
        expect(
            get("cycle.taskCreatedToPublicReview.medianHours.core").value
        ).toBe(960);
    });

    it("leaves out tasks without the interval, verification requests and tasks with unread rows", () => {
        const { get } = run([
            record({ dwellMs_submitted: 2 * HOUR }),
            record({ dwellMs_submitted: 4 * HOUR }),
            record(),
            record({ dwellMs_submitted: 100 * HOUR, reportModel: "Request" }),
            record({ dwellMs_submitted: 100 * HOUR, unrecognisedRows: 1 }),
        ]);

        expect(get("stage.submitted.medianHours.all")).toMatchObject({
            value: 3,
            n: 2,
        });
    });

    it("an empty sample is not computable, with the reason", () => {
        expect(
            run([record()]).get("stage.crossCheck.medianHours.core")
        ).toMatchObject({
            value: null,
            n: 0,
            status: "notComputable",
            reason: "no task in this slice has both ends of the interval",
        });
    });

    it("keeps a negative publication gap and counts it", () => {
        const { get } = run(
            [-2, 1, 4].map((hours) =>
                record({ internalPublishedToPublicReviewMs: hours * HOUR })
            )
        );

        expect(
            get("gap.internalPublishedToPublicReview.medianHours.core").value
        ).toBe(1);
        expect(
            get("gap.internalPublishedToPublicReview.negativeCount.core")
        ).toMatchObject({ value: 1, n: 3 });
    });

    it("the `type` misreading is measured apart from the real gap", () => {
        const { get } = run([
            record({
                firstTypePublishedAt: "2025-05-01T00:00:00.000Z",
                publishedAt: "2025-05-13T00:00:00.000Z",
                internalPublishedToPublicReviewMs: 2000,
            }),
        ]);

        expect(
            get("diagnostic.typePublishedToPublicReview.medianDays.core").value
        ).toBe(12);
        expect(
            get("gap.internalPublishedToPublicReview.medianDays.core").value
        ).toBe(0);
    });
});

describe("aggregateMetrics: backlog", () => {
    const open = (idleDays: number, extra = {}) =>
        record({ isOpen: true, stateAtCutOff: "assigned", idleDays, ...extra });
    const records = [
        open(10),
        open(30),
        open(30.5, { stateAtCutOff: "submitted" }),
        open(200, { hasReviewContent: false }),
        open(400, { hasReviewContent: true, stateAtCutOff: "unassigned" }),
        open(900, { reportModel: "Request", stateAtCutOff: "assignedRequest" }),
        record({ isOpen: null, stateAtCutOff: null }),
        record(),
    ];

    it("counts open fact-checking tasks and buckets their idle time", () => {
        const { value, get } = run(records);

        expect(get("backlog.open.core")).toMatchObject({ value: 5, n: 7 });
        expect(value("backlog.openStarted.core")).toBe(4);
        expect(value("backlog.openIncludingRequests.core")).toBe(6);
        expect(value("backlog.stateUnknown.core")).toBe(1);
        expect(value("backlog.idle.d0_30.core")).toBe(2);
        expect(value("backlog.idle.d31_90.core")).toBe(1);
        expect(value("backlog.idle.d91_180.core")).toBe(0);
        expect(value("backlog.idle.d181_365.core")).toBe(1);
        expect(get("backlog.idle.d366plus.core")).toMatchObject({
            value: 1,
            n: 5,
        });
        expect(get("backlog.idleMedianDays.core")).toMatchObject({
            value: 30.5,
            n: 5,
            unit: "days",
        });
        expect(value("backlog.state.assigned.core")).toBe(3);
        expect(value("backlog.state.submitted.core")).toBe(1);
        expect(get("backlog.withoutContent.core")).toMatchObject({
            value: 1,
            n: 2,
        });
    });

    it("content is not computable when the form was not exported", () => {
        expect(run([open(5)]).get("backlog.withoutContent.core")).toMatchObject(
            { value: null, status: "notComputable" }
        );
    });
});

describe("aggregateMetrics: cross-check coverage", () => {
    it("is the share of published fact-checks that passed through cross-checking", () => {
        const published = { internalPublishedAt: "2025-06-01T00:00:00.000Z" };
        const { get } = run([
            record({ ...published, crossChecked: true }),
            record({ ...published, crossChecked: true }),
            record({ ...published }),
            record({ crossChecked: true }),
            record({ ...published, reportModel: "Informative News" }),
            record({ hasHistory: false }),
        ]);

        expect(get("crossCheck.coveragePublished.core")).toMatchObject({
            value: 0.6667,
            n: 3,
            unit: "ratio",
        });
        expect(get("crossCheck.coverageAllTasks.core")).toMatchObject({
            value: 0.75,
            n: 4,
        });
        expect(run([]).get("crossCheck.coveragePublished.core")).toMatchObject({
            value: null,
            reason: "the denominator is empty",
        });
    });
});

describe("aggregateMetrics: contributors, without identities", () => {
    const at = (daysBefore: number) => asOfMs - daysBefore * DAY;
    const records = [
        record({
            actorTokens: ["u1", "u2"],
            actorRows: [6, 1],
            actorLastActivityMs: [at(10), at(400)],
            assigneeTokens: ["u1"],
        }),
        record({
            actorTokens: ["u1", "u3"],
            actorRows: [2, 1],
            actorLastActivityMs: [at(100), at(60)],
            assigneeTokens: ["u1", "u3"],
        }),
        record({
            ...inNamespace("oficina", "workshop"),
            actorTokens: ["u4"],
            actorRows: [5],
            actorLastActivityMs: [at(1)],
            assigneeTokens: ["u4"],
        }),
        record(),
    ];

    it("counts distinct people, recent activity, one-offs and concentration", () => {
        const { value, get } = run(records);

        expect(get("contributors.actors.total.core")).toMatchObject({
            value: 3,
            unit: "people",
        });
        expect(value("contributors.actors.total.all")).toBe(4);
        expect(get("contributors.actors.active30d.core")).toMatchObject({
            value: 1,
            n: 3,
        });
        expect(value("contributors.actors.active90d.core")).toBe(2);
        expect(value("contributors.actors.active365d.core")).toBe(2);
        expect(get("contributors.actors.oneOff.core")).toMatchObject({
            value: 2,
            n: 3,
        });
        // u1 worked on two tasks; u2 and u3 on one each
        expect(get("contributors.actors.oneTask.core")).toMatchObject({
            value: 2,
            n: 3,
        });
        // u1 wrote 8 of the 10 attributed rows in `main`
        expect(get("contributors.actors.top1Share.core")).toMatchObject({
            value: 0.8,
            n: 10,
        });
        expect(value("contributors.assignees.total.core")).toBe(2);
        expect(get("contributors.assignees.oneOff.core")).toMatchObject({
            value: 1,
            n: 2,
        });
    });

    it("gives no share or top figure when it would describe one person", () => {
        const { get } = run(records);

        expect(get("contributors.assignees.top1Share.core")).toMatchObject({
            value: null,
            status: "notComputable",
            reason: "fewer than 3 assignees: a share would describe one person",
        });
        expect(get("contributors.assignees.top1Tasks.core").value).toBeNull();
        expect(
            get("contributors.actors.top1Share.type.workshop").value
        ).toBeNull();
        expect(
            run(records, { minPeopleForShare: 2 }).get(
                "contributors.assignees.top1Share.core"
            )
        ).toMatchObject({ value: 1, n: 2 });
        expect(JSON.stringify(run(records).metrics)).not.toMatch(/"u\d"/);
    });
});

describe("aggregateMetrics: data quality", () => {
    it("counts what the history could not tell", () => {
        const { get } = run([
            record({ chainGaps: 2, flags: ["chainGap"], typeFallbackRows: 2 }),
            record({
                unrecognisedRows: 1,
                historyRows: 4,
                flags: ["unrecognisedRows", "historyStartsMidLife"],
            }),
            record({
                flags: [
                    "documentStateMismatch",
                    "publishedTransitionUnrecorded",
                ],
                duplicateRows: 1,
            }),
            record({ hasHistory: false, historyRows: 0, flags: ["noHistory"] }),
        ]);

        expect(get("quality.tasksWithChainGaps.core")).toMatchObject({
            value: 1,
            n: 3,
        });
        expect(get("quality.tasksWithUnrecognisedRows.core").value).toBe(1);
        expect(get("quality.tasksWithDocumentStateMismatch.core").value).toBe(
            1
        );
        expect(get("quality.publishedTransitionUnrecorded.core").value).toBe(1);
        expect(get("quality.historyStartsMidLife.core").value).toBe(1);
        // rows accepted: 3 + (4 - 1) + (3 - 1) + 0
        expect(
            get("quality.historyRows.typePublishedNotPublished.core")
        ).toMatchObject({ value: 2, n: 8, unit: "rows" });
    });
});

describe("aggregateMetrics: claims", () => {
    it("is not computable when the claims were not exported", () => {
        expect(run([record()]).get("claims.total.all")).toMatchObject({
            value: null,
            status: "notComputable",
            reason: "the claims collection was not exported",
        });
    });

    it("counts claims per scope and year, and the test and workshop share", () => {
        const claims = [
            claim(),
            claim({ isHidden: true }),
            claim({ ...inNamespace("test-environment", "test") }),
            claim({ ...inNamespace("oficina", "workshop") }),
            claim({ ...inNamespace("oficina", "workshop"), isDeleted: true }),
            claim({ cohortYear: 2025 }),
        ];
        const { get, value, cohorts } = run([], { claims });

        expect(get("claims.total.all")).toMatchObject({
            value: 6,
            unit: "claims",
        });
        expect(value("claims.total.all.y2024")).toBe(5);
        expect(value("claims.total.core.y2024")).toBe(2);
        expect(value("claims.visible.all.y2024")).toBe(3);
        expect(value("claims.testOrWorkshop.all.y2024")).toBe(3);
        expect(get("claims.testOrWorkshopShare.all.y2024")).toMatchObject({
            value: 0.6,
            n: 5,
            unit: "ratio",
        });
        expect(value("claims.total.ns.oficina")).toBe(2);
        expect(cohorts.find((cohort) => cohort.id === "y2024")).toMatchObject({
            tasks: 0,
            claims: 5,
        });
        expect(
            run([], { claims: [] }).get("claims.testOrWorkshopShare.all")
        ).toMatchObject({ value: null, reason: "no claim in this slice" });
    });
});
