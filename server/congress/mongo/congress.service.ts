import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model, Types } from "mongoose";
import type {
    FiledDraft,
    ICongressService,
    SpeechUpsertStatus,
    StoredMember,
    StoredSpeech,
} from "../../interfaces/congress.service.interface";
import { Personality } from "../../personality/mongo/schemas/personality.schema";
import type { PersonalityDocument } from "../../personality/mongo/schemas/personality.schema";
import { toError } from "../../util/error-handling";
import type {
    DraftRecord,
    House,
    MemberRecord,
    SpeechRecord,
} from "../pipeline/types";
import { contentHash, recordHash } from "../shared/congress.rules";
import {
    CongressDraft,
    CongressDraftDocument,
} from "./schemas/congress-draft.schema";
import {
    CongressMember,
    CongressMemberDocument,
} from "./schemas/congress-member.schema";
import {
    CongressSpeech,
    CongressSpeechDocument,
} from "./schemas/congress-speech.schema";

/** Long enough to store a speech of thousands of sentences. */
const RESERVATION_MS = 5 * 60 * 1000;

const isDuplicateKey = (error: unknown) => toError(error).code === 11000;

const toStoredMember = (doc: any): StoredMember => ({
    ...doc,
    _id: String(doc._id),
    personality: doc.personality ? String(doc.personality) : undefined,
});

const toStoredSpeech = (doc: any): StoredSpeech => ({
    ...doc,
    _id: String(doc._id),
    claimId: doc.claimId ? String(doc.claimId) : undefined,
});

@Injectable()
export class MongoCongressService implements ICongressService {
    constructor(
        @InjectModel(CongressMember.name)
        private readonly memberModel: Model<CongressMemberDocument>,
        @InjectModel(CongressSpeech.name)
        private readonly speechModel: Model<CongressSpeechDocument>,
        @InjectModel(CongressDraft.name)
        private readonly draftModel: Model<CongressDraftDocument>,
        @InjectModel(Personality.name)
        private readonly personalityModel: Model<PersonalityDocument>
    ) {}

    async findMember(
        house: House,
        externalId: string
    ): Promise<StoredMember | null> {
        const member = await this.memberModel
            .findOne({ house, externalId })
            .lean();
        return member ? toStoredMember(member) : null;
    }

    async saveMember(
        member: MemberRecord,
        personality: string | undefined
    ): Promise<StoredMember> {
        const { house, externalId, ...fields } = member;
        const optional = {
            fullName: fields.fullName,
            wikidataId: fields.wikidataId,
            wikidataMatch: fields.wikidataMatch,
            profileUrl: fields.profileUrl,
            personality: personality && new Types.ObjectId(personality),
        };
        const present = Object.entries(optional).filter(([, value]) => value);
        const absent = Object.entries(optional).filter(([, value]) => !value);
        const saved = await this.memberModel
            .findOneAndUpdate(
                { house, externalId },
                {
                    $set: {
                        name: fields.name,
                        party: fields.party,
                        state: fields.state,
                        inOffice: fields.inOffice,
                        ...Object.fromEntries(present),
                    },
                    ...(absent.length && {
                        $unset: Object.fromEntries(
                            absent.map(([key]) => [key, 1])
                        ),
                    }),
                },
                { upsert: true, new: true }
            )
            .lean();
        return toStoredMember(saved);
    }

    async findPersonalityByWikidata(wikidataId: string) {
        const found: any = await this.personalityModel
            .findOne({
                wikidata: wikidataId,
                // The soft-delete plugin hides deleted rows unless asked.
                isDeleted: { $in: [true, false, null] } as any,
            })
            .select("_id isDeleted")
            .lean();
        return found
            ? { _id: String(found._id), isDeleted: Boolean(found.isDeleted) }
            : null;
    }

    async findUnidentifiedPersonality(slug: string): Promise<string | null> {
        const found = await this.personalityModel
            .findOne({
                slug,
                isDeleted: false,
                wikidata: { $in: [null, ""] },
            } as any)
            .select("_id")
            .lean();
        return found ? String(found._id) : null;
    }

    async isActivePersonality(personalityId: string): Promise<boolean> {
        return Boolean(
            await this.personalityModel.exists({
                _id: personalityId,
                isDeleted: false,
            } as any)
        );
    }

    async findSpeech(
        house: House,
        externalId: string
    ): Promise<StoredSpeech | null> {
        const speech = await this.speechModel
            .findOne({ house, externalId })
            .lean();
        return speech ? toStoredSpeech(speech) : null;
    }

    async upsertSpeech(speech: SpeechRecord): Promise<SpeechUpsertStatus> {
        const { house, externalId } = speech;
        const hashes = {
            contentHash: contentHash(speech),
            recordHash: recordHash(speech),
        };
        const publishedAt = speech.publishedAt && new Date(speech.publishedAt);
        const metadata = {
            memberExternalId: speech.memberExternalId,
            memberName: speech.memberName,
            party: speech.party,
            state: speech.state,
            startedAt: new Date(speech.startedAt),
            sourceUrl: speech.sourceUrl,
            ...(speech.sessionType && { sessionType: speech.sessionType }),
        };
        const checkable = speech.sentences.filter((s) => s.checkable);
        const content = {
            pipelineVersion: speech.pipelineVersion,
            paragraphs: speech.paragraphs,
            sentences: checkable.map(({ index, text, score }) => ({
                index,
                text,
                score,
            })),
            sentenceCount: speech.paragraphs.flat().length,
            checkableCount: checkable.length,
        };

        const stored = await this.speechModel
            .findOne({ house, externalId })
            .select("contentHash recordHash publishedAt claimId")
            .lean();
        if (!stored) {
            try {
                await this.speechModel.create({
                    house,
                    externalId,
                    ...metadata,
                    ...content,
                    ...hashes,
                    ...(publishedAt && { publishedAt }),
                    processedAt: new Date(),
                });
                return "created";
            } catch (error) {
                // Another request created it first: treat this as an update.
                if (isDuplicateKey(error)) return this.upsertSpeech(speech);
                throw error;
            }
        }

        const isEarlier =
            publishedAt &&
            (!stored.publishedAt || publishedAt < stored.publishedAt);
        if (stored.recordHash === hashes.recordHash && !isEarlier) {
            return "unchanged";
        }

        const changes = {
            ...metadata,
            ...(isEarlier && { publishedAt }),
        };
        if (stored.contentHash === hashes.contentHash && stored.claimId) {
            // Same text, so the claim still stands: only correct the rest.
            await this.speechModel.updateOne(
                { _id: stored._id },
                { $set: { ...changes, recordHash: hashes.recordHash } }
            );
            return "updated";
        }
        const updated = await this.speechModel.updateOne(
            { _id: stored._id, ...this.withoutClaim() },
            { $set: { ...changes, ...content, ...hashes } }
        );
        return updated.matchedCount ? "updated" : "locked";
    }

    async reserveForClaim(speechId: string): Promise<StoredSpeech | null> {
        const speech = await this.speechModel
            .findOneAndUpdate(
                { _id: speechId, ...this.withoutClaim() },
                {
                    $set: {
                        reservedUntil: new Date(Date.now() + RESERVATION_MS),
                    },
                },
                { new: true }
            )
            .lean();
        return speech ? toStoredSpeech(speech) : null;
    }

    async releaseReservation(speechId: string): Promise<void> {
        await this.speechModel.updateOne(
            { _id: speechId },
            { $unset: { reservedUntil: 1 } }
        );
    }

    async setClaim(speechId: string, claimId: string): Promise<void> {
        await this.speechModel.updateOne(
            { _id: speechId },
            {
                $set: { claimId: new Types.ObjectId(claimId) },
                $unset: { reservedUntil: 1 },
            }
        );
    }

    async findFiledDraft(
        speechId: string,
        sentenceIndex: number
    ): Promise<FiledDraft | null> {
        const draft = await this.draftModel
            .findOne({ speech: speechId, sentenceIndex })
            .lean();
        return draft
            ? { claimId: String(draft.claimId), dataHash: draft.data_hash }
            : null;
    }

    async recordFiledDraft(
        speechId: string,
        draft: DraftRecord,
        filed: FiledDraft
    ): Promise<void> {
        // First, so a retry after a failure in between repairs the count.
        await this.speechModel.updateOne(
            { _id: speechId },
            { $addToSet: { filedSentences: draft.sentenceIndex } }
        );
        try {
            await this.draftModel.create({
                speech: new Types.ObjectId(speechId),
                sentenceIndex: draft.sentenceIndex,
                claimId: new Types.ObjectId(filed.claimId),
                data_hash: filed.dataHash,
                draftedBy: draft.draftedBy,
                suggestedClassification: draft.classification,
                sources: draft.sources,
                filedAt: new Date(),
            });
        } catch (error) {
            // A concurrent request for the same sentence recorded it.
            if (!isDuplicateKey(error)) throw error;
        }
    }

    /** Has no claim, and no request is creating one. */
    private withoutClaim() {
        return {
            claimId: { $exists: false },
            $or: [
                { reservedUntil: { $exists: false } },
                { reservedUntil: { $lt: new Date() } },
            ],
        };
    }
}
