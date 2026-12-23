import { z } from "zod";

/** Where in the public record a passage is, so anyone can go and look. */
export const RecordLocatorSchema = z.discriminatedUnion("kind", [
    z.strictObject({
        kind: z.literal("video"),
        url: z.url({ protocol: /^https?$/ }),
        startSeconds: z.number().nonnegative(),
    }),
    z.strictObject({
        kind: z.literal("minutes"),
        url: z.url({ protocol: /^https?$/ }),
        page: z.number().int().positive().nullable(),
    }),
]);
export type RecordLocator = z.output<typeof RecordLocatorSchema>;

export interface CouncilCity {
    name: string;
    /** Two-letter state code. */
    state: string;
    /** SAPL root, e.g. https://sapl.cidade.uf.leg.br */
    saplUrl: string;
}

export interface CouncilSession {
    /** Stable across re-imports: `<sapl host>:<session id>`. */
    externalId: string;
    title: string;
    date: string;
    pageUrl: string;
    minutesUrl: string | null;
    videoUrl: string | null;
}

export interface CouncilPassage {
    text: string;
    /** As written in the record; null when the record does not name anyone. */
    speaker: string | null;
    locator: RecordLocator;
}

/** What makes a sentence checkable; used to explain why it was suggested. */
export type CheckableSignal =
    | "money"
    | "percentage"
    | "quantity"
    | "date"
    | "comparison"
    | "record"
    | "law";

export interface CandidateSentence extends CouncilPassage {
    signals: CheckableSignal[];
    /** Neighbouring text, so the sentence is not read out of context. */
    context: string;
}

/**
 * A starting point for the student. It never carries a verdict or a finding:
 * those would be unreviewed claims about a named person.
 */
export interface DraftedCheck {
    questions: string[];
    places: { title: string; url: string | null; why: string }[];
    /** What the student has to confirm in the record before anything else. */
    confirmFirst: string[];
}
