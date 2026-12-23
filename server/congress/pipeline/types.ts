/**
 * Contract between the congress worker (fetch, segment, classify, select,
 * draft) and the congress API (store, file into the review queue, show).
 * Plain data only: the worker runs outside Nest.
 */
export const HOUSES = ["camara", "senado"] as const;
export type House = typeof HOUSES[number];

export interface MemberRecord {
    house: House;
    /** The house's own numeric id of the member, as a string. */
    externalId: string;
    name: string;
    fullName?: string;
    party: string;
    state: string;
    inOffice: boolean;
    /** Absent when no Wikidata item could be tied to the member's house id. */
    wikidataId?: string;
    /** How the item was found; only an id match is trusted without a person. */
    wikidataMatch?: "house-id" | "name-and-birth" | "manual";
    profileUrl?: string;
}

export interface SentenceRecord {
    /** Position of the sentence in the segmented speech, from 0. */
    index: number;
    text: string;
    /** Classifier score, 0 to 1. */
    score: number;
    checkable: boolean;
}

export interface SpeechRecord {
    house: House;
    /** Stable id: the house's id, or one derived from member and start time. */
    externalId: string;
    memberExternalId: string;
    memberName: string;
    /** Party and state on the day of the speech, not today's. */
    party: string;
    state: string;
    /** ISO date-time with offset. */
    startedAt: string;
    /** When the transcript was first seen published, ISO; absent if unknown. */
    publishedAt?: string;
    sessionType?: string;
    /** Official page of the speech; first source of every draft. */
    sourceUrl: string;
    /** Speaker's own words, with stenographic furniture removed. */
    paragraphs: string[][];
    sentences: SentenceRecord[];
    /** Version of segmenter + classifier that produced `sentences`. */
    pipelineVersion: string;
}

export interface DraftSource {
    href: string;
    title?: string;
    field?: "summary" | "report" | "verification";
    quotedText?: string;
}

/** What a checker finds prefilled in the review form. Never a published verdict. */
export interface DraftRecord {
    house: House;
    speechExternalId: string;
    sentenceIndex: number;
    questions: string[];
    report?: string;
    verification?: string;
    summary?: string;
    /** Suggested label, one of ClassificationEnum; a person must confirm it. */
    classification?: string;
    sources: DraftSource[];
    /** Name of the drafter that wrote it, for audit. */
    draftedBy: string;
}

export interface PartyBalanceRow {
    party: string;
    speeches: number;
    speechShare: number;
    checkable: number;
    selected: number;
    selectedShare: number;
    /** selectedShare - speechShare, in fractions (0.02 = 2 points). */
    gap: number;
}
