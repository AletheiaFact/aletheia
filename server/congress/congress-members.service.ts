import { Inject, Injectable, Logger } from "@nestjs/common";
import type {
    ICongressService,
    StoredMember,
} from "../interfaces/congress.service.interface";
import type { IPersonalityService } from "../interfaces/personality.service.interface";
import { deriveSlug } from "../personality/shared/personality.rules";
import { toError } from "../util/error-handling";
import type { House, MemberRecord } from "./pipeline/types";
import { isTrustedMatch } from "./shared/congress.rules";

export type MemberConflict =
    /** A personality with this name holds another Wikidata id. */
    | "namesake-with-other-wikidata"
    /** A personality with this name has no Wikidata id: it may be someone else. */
    | "namesake-without-wikidata"
    /** The personality with this Wikidata id was deleted by an admin. */
    | "personality-deleted"
    /** The member is linked to a personality with another Wikidata id. */
    | "already-linked-to-other-wikidata"
    /** The Wikidata item cannot back a personality. */
    | "wikidata-unusable";

export interface MemberResult {
    house: House;
    externalId: string;
    status: "linked" | "unlinked" | "conflict" | "failed";
    personality?: string;
    /** Why the member is not linked. */
    reason?:
        | MemberConflict
        | "no-wikidata"
        | "match-needs-confirmation"
        | "personality-service-error";
}

type Link = Pick<MemberResult, "status" | "personality" | "reason">;

/** Stores the members and ties each one to its personality by Wikidata id. */
@Injectable()
export class CongressMembersService {
    private readonly logger = new Logger(CongressMembersService.name);

    constructor(
        @Inject("CongressService")
        private readonly congress: ICongressService,
        @Inject("PersonalityService")
        private readonly personalities: IPersonalityService
    ) {}

    /** One at a time: two members can resolve to the same new personality. */
    async upsertAll(members: MemberRecord[]): Promise<MemberResult[]> {
        const results: MemberResult[] = [];
        for (const member of members) {
            results.push(await this.upsert(member));
        }
        return results;
    }

    private async upsert(received: MemberRecord): Promise<MemberResult> {
        const { house, externalId } = received;
        const stored = await this.congress.findMember(house, externalId);
        const member = this.keepIdentity(received, stored);
        const link = await this.resolveLink(member, stored);
        await this.congress.saveMember(
            // A refused id is not stored over the one the link is based on.
            link.reason === "already-linked-to-other-wikidata"
                ? {
                      ...member,
                      wikidataId: stored?.wikidataId,
                      wikidataMatch: stored?.wikidataMatch,
                  }
                : member,
            link.personality
        );
        return { house, externalId, ...link };
    }

    /** The daily run must not undo a person's choice or drop a known id. */
    private keepIdentity(
        member: MemberRecord,
        stored: StoredMember | null
    ): MemberRecord {
        const keep =
            stored?.wikidataId &&
            member.wikidataMatch !== "manual" &&
            (stored.wikidataMatch === "manual" ||
                !member.wikidataId ||
                (stored.personality && !isTrustedMatch(member)));
        return keep
            ? {
                  ...member,
                  wikidataId: stored.wikidataId,
                  wikidataMatch: stored.wikidataMatch,
              }
            : member;
    }

    private async resolveLink(
        member: MemberRecord,
        stored: StoredMember | null
    ): Promise<Link> {
        const { wikidataId } = member;
        if (!wikidataId) return { status: "unlinked", reason: "no-wikidata" };
        if (!isTrustedMatch(member)) {
            return { status: "unlinked", reason: "match-needs-confirmation" };
        }
        if (
            stored?.personality &&
            stored.wikidataId !== wikidataId &&
            member.wikidataMatch !== "manual"
        ) {
            return {
                status: "conflict",
                personality: stored.personality,
                reason: "already-linked-to-other-wikidata",
            };
        }

        const holder = await this.congress.findPersonalityByWikidata(
            wikidataId
        );
        if (holder) {
            return holder.isDeleted
                ? { status: "conflict", reason: "personality-deleted" }
                : { status: "linked", personality: holder._id };
        }
        // findOrCreatePersonality would write the Wikidata id on this one,
        // on the strength of the name alone.
        if (
            await this.congress.findUnidentifiedPersonality(
                deriveSlug(member.name)
            )
        ) {
            return { status: "conflict", reason: "namesake-without-wikidata" };
        }
        return this.createPersonality(member.name, wikidataId);
    }

    private async createPersonality(
        name: string,
        wikidataId: string
    ): Promise<Link> {
        try {
            const personality: any =
                await this.personalities.findOrCreatePersonality({
                    name,
                    wikidata: { id: wikidataId },
                });
            if (!personality) {
                return { status: "conflict", reason: "wikidata-unusable" };
            }
            // It falls back to a personality with the same name.
            if (personality.wikidata !== wikidataId) {
                return {
                    status: "conflict",
                    reason: "namesake-with-other-wikidata",
                };
            }
            return { status: "linked", personality: String(personality._id) };
        } catch (error) {
            const { message, stack } = toError(error);
            this.logger.error(
                `Personality for ${wikidataId} not created: ${message}`,
                stack
            );
            // The member is stored without a link and the next run retries.
            return { status: "failed", reason: "personality-service-error" };
        }
    }
}
