import { z } from "zod";
import { ClassificationEnum, ClassificationKey } from "../classification";
import { nonEmptyText } from "../schemas";

const classification = z.enum(
    Object.keys(ClassificationEnum).filter((key) =>
        Number.isNaN(Number(key))
    ) as [ClassificationKey, ...ClassificationKey[]]
);

export const CheckSourceSchema = z.strictObject({
    href: z.url({ protocol: /^https?$/ }).max(2000),
    field: z.enum(["summary", "report", "verification"]),
    /** Words of that field which this source supports. */
    quotedText: nonEmptyText(500),
    kind: z.enum([
        "database",
        "document",
        "academic",
        "authority",
        "conceptual",
        "news",
    ]),
});

/** A check in progress: every field may be empty while it is a draft. */
export const CheckDraftSchema = z.strictObject({
    questions: z.array(z.string().trim().max(300)).max(10),
    report: z.string().max(20000),
    verification: z.string().max(5000),
    summary: z.string().max(3000),
    classification: classification.nullable(),
    sources: z.array(CheckSourceSchema).max(40),
});

export const CheckSubmissionSchema = CheckDraftSchema.extend({
    questions: z.array(nonEmptyText(300)).min(1).max(10),
    report: nonEmptyText(20000),
    verification: nonEmptyText(5000),
    summary: nonEmptyText(3000),
    classification,
});

export type CheckSource = z.output<typeof CheckSourceSchema>;
export type CheckDraft = z.output<typeof CheckDraftSchema>;
export type CheckSubmission = z.output<typeof CheckSubmissionSchema>;

export const EMPTY_CHECK: CheckDraft = {
    questions: [],
    report: "",
    verification: "",
    summary: "",
    classification: null,
    sources: [],
};
