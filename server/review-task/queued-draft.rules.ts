/** Fields of the review form that a queued task can already hold. */
const DRAFT_FIELDS = [
    "summary",
    "questions",
    "report",
    "verification",
    "sources",
    "classification",
    "visualEditor",
    "reviewDataHtml",
] as const;

const isEmpty = (value: unknown) =>
    value === undefined ||
    value === null ||
    value === "" ||
    (Array.isArray(value) && value.length === 0);

/**
 * The draft a queued (`unassigned`) task holds that the request leaves out.
 * The web form replaces the whole machine when it assigns the task, and the
 * assignment step does not show the review fields, so an empty one there
 * means "not loaded", never "cleared by the checker".
 */
export function keptQueuedDraft(
    stored: { value?: unknown; context?: any } | undefined,
    incoming: Record<string, any>
): Record<string, unknown> {
    if (stored?.value !== "unassigned") return {};
    const draft = stored.context?.reviewData ?? {};
    return Object.fromEntries(
        DRAFT_FIELDS.filter(
            (field) => isEmpty(incoming[field]) && !isEmpty(draft[field])
        ).map((field) => [field, draft[field]])
    );
}

/** `reviewData` with the review form blanked, keeping who works on it. */
export function withoutDraft(
    reviewData: Record<string, any>
): Record<string, any> {
    const cleaned: Record<string, any> = {
        ...reviewData,
        summary: "",
        questions: [],
        report: "",
        verification: "",
        sources: [],
        classification: "",
    };
    // Built from the fields above, and absent until something is saved.
    delete cleaned.visualEditor;
    delete cleaned.reviewDataHtml;
    return cleaned;
}
