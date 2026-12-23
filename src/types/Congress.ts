import type { House, PartyBalanceRow } from "../../server/congress/pipeline/types";
import type { PaginatedResponse } from "./ApiResponse";

export type { House, PartyBalanceRow };

export interface CongressMember {
    _id: string;
    house: House;
    externalId: string;
    name: string;
    party: string;
    state: string;
    inOffice: boolean;
    wikidataId?: string;
    profileUrl?: string;
    /** Absent while the member has no public personality page. */
    personality?: { _id: string; slug: string; name: string; avatar?: string };
    /** Plenary speeches processed. */
    speechCount: number;
    /** Published checks. */
    checkedCount: number;
}

export interface CongressMembersResponse
    extends PaginatedResponse<CongressMember> {
    /** Every value the filters can take, whatever the current filter. */
    parties: string[];
    states: string[];
}

export interface CongressCheck {
    data_hash: string;
    sentence: string;
    classification: string;
    methodology?: string;
    /** Day of the speech. */
    date: string;
    reviewedAt?: string;
    reportHref: string;
    speechUrl: string;
    /** Party and state on the day of the speech. */
    party: string;
    state: string;
}

export interface MemberChecksResponse {
    /** null when the personality is not a member of Congress. */
    member: CongressMember | null;
    checks: PaginatedResponse<CongressCheck>;
}

export interface CongressStats {
    from: string | null;
    to: string | null;
    speeches: number;
    processed: number;
    processedWithin24h: number;
    withPublishedAt: number;
    checkable: number;
    /** Drafts filed in the review queue. */
    filed: number;
    rows: PartyBalanceRow[];
}
