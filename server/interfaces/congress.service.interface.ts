import type { ClassificationKey } from "../../lib/classification";
import type {
    DraftRecord,
    House,
    MemberRecord,
    PartyBalanceRow,
    SpeechRecord,
} from "../congress/pipeline/types";

/** Ids are strings on both sides of these interfaces, whatever the backend. */
export interface StoredMember extends MemberRecord {
    _id: string;
    personality?: string;
}

export interface StoredSpeech
    extends Omit<SpeechRecord, "sentences" | "startedAt" | "publishedAt"> {
    _id: string;
    startedAt: Date;
    publishedAt?: Date;
    /** Only the checkable ones. */
    sentences: { index: number; text: string; score: number }[];
    claimId?: string;
}

export interface FiledDraft {
    claimId: string;
    dataHash: string;
}

/**
 * - `locked`: the text or the pipeline version changed, but a claim was
 *   already created from the stored text, so it was kept.
 */
export type SpeechUpsertStatus = "created" | "updated" | "unchanged" | "locked";

/** Storage of the congress pipeline: members, speeches and filed drafts. */
export type ICongressService = {
    findMember(house: House, externalId: string): Promise<StoredMember | null>;
    saveMember(
        member: MemberRecord,
        personality: string | undefined
    ): Promise<StoredMember>;
    /** Soft-deleted personalities included. */
    findPersonalityByWikidata(
        wikidataId: string
    ): Promise<{ _id: string; isDeleted: boolean } | null>;
    /** An active personality with this slug and no Wikidata id. */
    findUnidentifiedPersonality(slug: string): Promise<string | null>;
    isActivePersonality(personalityId: string): Promise<boolean>;

    findSpeech(house: House, externalId: string): Promise<StoredSpeech | null>;
    upsertSpeech(speech: SpeechRecord): Promise<SpeechUpsertStatus>;
    /**
     * Reserves the speech for creating its claim. Null when it already has
     * one or another request holds the reservation.
     */
    reserveForClaim(speechId: string): Promise<StoredSpeech | null>;
    releaseReservation(speechId: string): Promise<void>;
    setClaim(speechId: string, claimId: string): Promise<void>;

    findFiledDraft(
        speechId: string,
        sentenceIndex: number
    ): Promise<FiledDraft | null>;
    recordFiledDraft(
        speechId: string,
        draft: DraftRecord,
        filed: FiledDraft
    ): Promise<void>;
};

export interface PublicMember {
    _id: string;
    house: House;
    externalId: string;
    name: string;
    party: string;
    state: string;
    inOffice: boolean;
    wikidataId?: string;
    profileUrl?: string;
    /** Absent when there is no link, or the personality is hidden. */
    personality?: { _id: string; slug: string; name: string };
    speechCount: number;
    checkedCount: number;
}

export interface PublicCheck {
    data_hash: string;
    sentence: string;
    classification: ClassificationKey;
    methodology?: string;
    /** Start of the speech. */
    date: string;
    reviewedAt?: string;
    reportHref: string;
    speechUrl: string;
    party: string;
    state: string;
}

export interface MembersQuery {
    page: number;
    pageSize: number;
    house?: House;
    party?: string;
    state?: string;
    q?: string;
    inOffice?: boolean;
}

export interface CongressStats {
    from: string | null;
    to: string | null;
    speeches: number;
    processed: number;
    processedWithin24h: number;
    /** Speeches with a known publication time: the base of the line above. */
    withPublishedAt: number;
    checkable: number;
    filed: number;
    rows: PartyBalanceRow[];
}

/** Public reads. They only ever return published reviews. */
export type ICongressReadService = {
    listMembers(query: MembersQuery): Promise<{
        data: PublicMember[];
        total: number;
        totalPages: number;
        parties: string[];
        states: string[];
    }>;
    getByPersonality(
        personalityId: string,
        page: number,
        pageSize: number
    ): Promise<{
        member: PublicMember | null;
        checks: { data: PublicCheck[]; total: number; totalPages: number };
    }>;
    getStats(range: { from?: Date; to?: Date }): Promise<CongressStats>;
};
