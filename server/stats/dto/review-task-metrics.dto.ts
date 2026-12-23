import { z } from "zod";
import { isoDateTime } from "../../../lib/schemas";

// Scope and cohort ids are made by the library from fixed words, years and
// namespace slugs (`core`, `type.hub`, `ns.<slug>`, `y2026`, `y2025_2026`).
const sliceId = z
    .string()
    .regex(/^[A-Za-z0-9._-]{1,120}$/, { error: "Invalid slice id" });

export const ReviewTaskMetricsQuerySchema = z.object({
    asOf: isoDateTime
        // z.number() refuses NaN, so a date the pattern lets through but the
        // runtime cannot read is a 400, never a cut-off of NaN.
        .transform((value) => Date.parse(value))
        .pipe(z.number())
        .optional()
        .meta({
            description:
                "Cut-off (ISO date-time with offset): nothing after this instant is counted. Default: now",
        }),
    publishedAtPolicy: z.enum(["first", "latest"]).optional().meta({
        description:
            "Which public review dates a task published more than once. Default: first",
    }),
    scope: sliceId.optional().meta({
        description:
            "Return only the metrics of this scope (an id from `scopes`, such as `core` or `ns.<slug>`). Default: every scope",
    }),
    cohort: sliceId.optional().meta({
        description:
            "Return only the metrics of this cohort (an id from `cohorts`, such as `all` or `y2026`). Default: every cohort",
    }),
});
export type ReviewTaskMetricsQueryDto = z.output<
    typeof ReviewTaskMetricsQuerySchema
>;
