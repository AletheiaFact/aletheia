import {
    BadRequestException,
    ConflictException,
    Inject,
    Injectable,
    Logger,
    NotFoundException,
    Scope,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { ClientSession, Model, Types } from "mongoose";
import { REQUEST } from "@nestjs/core";
import { TransactionHelper } from "./transaction.helper";
import {
    DiffValidatorService,
    PreviousSentenceSnapshot,
} from "../diff-validator.service";
import {
    CascadeService,
    SentenceHashRemap,
    SentenceTargetRemap,
} from "./cascade.service";
import { SentenceHashService } from "../sentence-hash.service";
import { Claim, ClaimDocument } from "../../mongo/schemas/claim.schema";
import {
    ClaimRevision,
    ClaimRevisionDocument,
} from "../../claim-revision/mongo/schemas/claim-revision.schema";
import {
    Sentence,
    SentenceDocument,
} from "../../types/sentence/mongo/schemas/sentence.schema";
import {
    Paragraph,
    ParagraphDocument,
} from "../../types/paragraph/mongo/schemas/paragraph.schema";
import {
    Speech,
    SpeechDocument,
} from "../../types/speech/mongo/schemas/speech.schema";
import {
    Debate,
    DebateDocument,
    TranscriptTurnStatus,
} from "../../types/debate/mongo/schemas/debate.schema";
import { HistoryType, TargetModel } from "../../../history/mongo/schemas/history.schema";
import type { BaseRequest } from "../../../types";
import { ContentModelEnum } from "../../../types/enums";
import slugify from "slugify";
import { ClaimEditCommitRequestDto } from "../dto/claim-edit-commit-request.dto";
import {
    ClaimEditableViewDto,
    ClaimEditCommitResponseDto,
    MetadataChangeEntry,
    SentenceViewDto,
} from "../dto/claim-edit-response.dto";
import type { IHistoryService } from "../../../interfaces/history.service.interface";
import type { IAdminEditorService } from "../../../interfaces/admin-editor.service.interface";

interface LoadedSentence extends PreviousSentenceSnapshot {
    speechId: string;
    paragraphId: string;
    personalityId?: string;
    props: object;
    topics?: unknown[];
}

interface LoadedStructure {
    claim: ClaimDocument;
    revision: ClaimRevisionDocument;
    speech: SpeechDocument | null;
    debate: DebateDocument | null;
    paragraphs: ParagraphDocument[];
    sentences: LoadedSentence[];
}

const refId = (ref: any): string => (ref?._id ?? ref).toString();

// Strips trailing spaces and tabs, but not newlines. A loop instead of
// /[ \t]+$/, which backtracks on long runs of blanks.
const trimTrailingBlanks = (text: string): string => {
    let end = text.length;
    while (end > 0 && (text[end - 1] === " " || text[end - 1] === "\t")) {
        end -= 1;
    }
    return text.slice(0, end);
};

@Injectable({ scope: Scope.REQUEST })
export class MongoAdminEditorService implements IAdminEditorService {
    private readonly logger = new Logger(MongoAdminEditorService.name);

    constructor(
        @Inject(REQUEST) private readonly req: BaseRequest,
        @InjectModel(Claim.name)
        private readonly ClaimModel: Model<ClaimDocument>,
        @InjectModel(ClaimRevision.name)
        private readonly ClaimRevisionModel: Model<ClaimRevisionDocument>,
        @InjectModel(Sentence.name)
        private readonly SentenceModel: Model<SentenceDocument>,
        @InjectModel(Paragraph.name)
        private readonly ParagraphModel: Model<ParagraphDocument>,
        @InjectModel(Speech.name)
        private readonly SpeechModel: Model<SpeechDocument>,
        @InjectModel(Debate.name)
        private readonly DebateModel: Model<DebateDocument>,
        private readonly txn: TransactionHelper,
        private readonly diffValidator: DiffValidatorService,
        private readonly cascade: CascadeService,
        private readonly hash: SentenceHashService,
        @Inject("HistoryService") private readonly historyService: IHistoryService
    ) {}

    async view(claimId: string): Promise<ClaimEditableViewDto> {
        const loaded = await this.loadStructure(claimId);
        const hashes = loaded.sentences.map((s) => s.dataHash);
        const [publishedHashes, reviewTaskHashes] = await Promise.all([
            this.cascade.findPublishedHashes(hashes, loaded.claim._id),
            this.cascade.findReviewTaskHashes(hashes, loaded.claim._id),
        ]);
        const published = new Set(publishedHashes);
        const withTask = new Set(reviewTaskHashes);
        const reviewStatusOf = (
            dataHash: string
        ): Pick<SentenceViewDto, "reviewStatus"> => {
            if (published.has(dataHash)) return { reviewStatus: "published" };
            if (withTask.has(dataHash)) return { reviewStatus: "in-progress" };
            return {};
        };
        const personalities = (loaded.claim.personalities ??
            []) as unknown as Array<{
            _id: any;
            name?: string;
            slug?: string;
        }>;
        const firstPersonalitySlug = personalities[0]?.slug;
        return {
            claimId: loaded.claim._id.toString(),
            claimSlug: loaded.claim.slug,
            nameSpace: loaded.claim.nameSpace,
            personalitySlug: firstPersonalitySlug,
            baseRevisionId: loaded.revision._id.toString(),
            contentModel: loaded.revision.contentModel,
            metadata: {
                title: loaded.revision.title,
                date:
                    loaded.revision.date instanceof Date
                        ? loaded.revision.date.toISOString()
                        : String(loaded.revision.date),
                sources: [],
                personalities: personalities.map((p) => ({
                    _id: p._id?.toString?.() ?? String(p._id),
                    name: p.name ?? "",
                    slug: p.slug,
                })),
            },
            sentences: loaded.sentences.map<SentenceViewDto>((s) => ({
                sentenceId: s.sentenceId,
                dataHash: s.dataHash,
                text: s.text,
                position: s.position,
                ...reviewStatusOf(s.dataHash),
                ...(loaded.debate && {
                    speechId: s.speechId,
                    personalityId: s.personalityId,
                }),
            })),
        };
    }

    async commit(
        claimId: string,
        payload: ClaimEditCommitRequestDto
    ): Promise<ClaimEditCommitResponseDto> {
        const userId = this.req.user?._id ?? "anonymous";
        this.logger.log(
            `Commit start — claimId=${claimId} user=${userId} ` +
                `sentenceOps=${(payload.sentenceOps ?? []).length}`
        );

        try {
            return await this.txn.runInTransaction(async (session) => {
                const loaded = await this.loadStructure(claimId, session);
                this.assertBaseRevision(loaded.claim, payload.baseRevisionId);

                if (loaded.debate) {
                    return await this.commitDebate(
                        loaded,
                        loaded.debate,
                        payload,
                        session
                    );
                }

                const metadataChanges = this.diffMetadata(
                    loaded.revision,
                    payload
                );
                const classified = this.diffValidator.classifyForEditOnly(
                    loaded.sentences,
                    payload.sentenceOps ?? []
                );
                const hasSentenceChange = classified.some(
                    (c) => c.intent !== "noop"
                );
                await this.assertDeletable(loaded, classified, session);

                if (metadataChanges.length === 0 && !hasSentenceChange) {
                    throw new BadRequestException({
                        statusCode: 400,
                        message: "No changes detected",
                        errorCode: "no-op",
                    });
                }

                const newRevisionId = new Types.ObjectId();

                const {
                    newContentId,
                    hashRemaps,
                    sentenceTargetRemaps,
                    sentenceDiff,
                } = hasSentenceChange
                    ? await this.buildNewContent(
                          loaded,
                          classified,
                          newRevisionId,
                          session
                      )
                    : {
                          newContentId: loaded.revision.contentId,
                          hashRemaps: [] as SentenceHashRemap[],
                          sentenceTargetRemaps: [] as SentenceTargetRemap[],
                          sentenceDiff: [] as Array<Record<string, unknown>>,
                      };

                const newRevision = await this.cloneRevisionWithMetadata(
                    loaded.revision,
                    loaded.claim._id as Types.ObjectId,
                    newRevisionId,
                    newContentId,
                    payload,
                    session
                );

                loaded.claim.latestRevision = newRevision._id;
                loaded.claim.slug = newRevision.slug;
                await loaded.claim.save({ session });

                const cascadeCounts = await this.cascade.applyOneToOneRemaps(
                    hashRemaps,
                    sentenceTargetRemaps,
                    loaded.claim._id as Types.ObjectId,
                    session
                );

                const historyEntry = await this.writeHistory(
                    loaded.claim._id.toString(),
                    loaded.revision,
                    newRevision,
                    metadataChanges,
                    sentenceDiff,
                    session
                );

                const response = {
                    newRevisionId: newRevision._id.toString(),
                    newSlug: newRevision.slug,
                    historyEntryId: historyEntry._id.toString(),
                    sentenceHashMap: hashRemaps,
                    cascadeSummary: {
                        reviewTasksUpdated: cascadeCounts.reviewTasksUpdated,
                        claimReviewsUpdated: cascadeCounts.claimReviewsUpdated,
                        reportsUpdated: cascadeCounts.reportsUpdated,
                        verificationRequestsUpdated:
                            cascadeCounts.verificationRequestsUpdated,
                        commentsUpdated: cascadeCounts.commentsUpdated,
                    },
                };

                this.logger.log(
                    `Commit success — claimId=${claimId} user=${userId} ` +
                        `newRevisionId=${response.newRevisionId} ` +
                        `metadataChanges=${metadataChanges.length} ` +
                        `sentenceHashRemaps=${hashRemaps.length} ` +
                        `reviewTasksUpdated=${cascadeCounts.reviewTasksUpdated} ` +
                        `claimReviewsUpdated=${cascadeCounts.claimReviewsUpdated} ` +
                        `vrUpdated=${cascadeCounts.verificationRequestsUpdated} ` +
                        `commentsUpdated=${cascadeCounts.commentsUpdated}`
                );
                return response;
            });
        } catch (err: any) {
            this.logger.error(
                `Commit failed — claimId=${claimId} user=${userId} ` +
                    `errorCode=${err?.response?.errorCode ?? "unknown"} ` +
                    `message=${err?.message ?? "unknown"}`,
                err?.stack
            );
            throw err;
        }
    }

    private async loadStructure(
        claimId: string,
        session?: ClientSession
    ): Promise<LoadedStructure> {
        if (!Types.ObjectId.isValid(claimId)) {
            throw new BadRequestException("Invalid claim id");
        }
        const q = this.ClaimModel.findById(claimId)
            .populate("latestRevision")
            .populate("personalities", "name slug");
        if (session) q.session(session);
        const claim = await q.exec();
        if (!claim) {
            throw new NotFoundException("Claim not found");
        }
        const revision =
            claim.latestRevision as unknown as ClaimRevisionDocument;
        if (!revision) {
            throw new NotFoundException("Claim revision not found");
        }

        const empty: LoadedStructure = {
            claim,
            revision,
            speech: null,
            debate: null,
            paragraphs: [],
            sentences: [],
        };

        if (revision.contentModel === ContentModelEnum.Debate) {
            const debateQuery = this.DebateModel.findById(revision.contentId);
            if (session) debateQuery.session(session);
            const debate = await debateQuery.exec();
            if (!debate) return empty;

            // Only speeches in `content` are approved and public; draft
            // transcript turns are edited through the transcript endpoints.
            const speechIds = (debate.content ?? []).map(refId);
            const speechesQuery = this.SpeechModel.find({
                _id: { $in: speechIds },
            });
            if (session) speechesQuery.session(session);
            const speechesById = new Map<string, SpeechDocument>();
            for (const s of await speechesQuery.exec()) {
                speechesById.set(s._id.toString(), s);
            }
            const speeches = speechIds
                .map((id) => speechesById.get(id))
                .filter((s): s is SpeechDocument => !!s);

            return {
                ...empty,
                debate,
                ...(await this.loadSpeechSentences(speeches, session)),
            };
        }

        if (revision.contentModel !== ContentModelEnum.Speech) {
            return empty;
        }

        const speechQuery = this.SpeechModel.findById(revision.contentId);
        if (session) speechQuery.session(session);
        const speech = await speechQuery.exec();
        if (!speech) return empty;

        return {
            ...empty,
            speech,
            ...(await this.loadSpeechSentences([speech], session)),
        };
    }

    // Loads the paragraphs and sentences of the given speeches, in order,
    // with one query per collection regardless of the number of speeches.
    private async loadSpeechSentences(
        speeches: SpeechDocument[],
        session?: ClientSession
    ): Promise<{
        paragraphs: ParagraphDocument[];
        sentences: LoadedSentence[];
    }> {
        const paragraphIds = speeches.flatMap((speech) =>
            (speech.content ?? []).map(refId)
        );
        const paragraphsQuery = this.ParagraphModel.find({
            _id: { $in: paragraphIds },
        });
        if (session) paragraphsQuery.session(session);
        const paragraphsById = new Map<string, ParagraphDocument>();
        for (const p of await paragraphsQuery.exec()) {
            paragraphsById.set(p._id.toString(), p);
        }

        const sentenceIds = [...paragraphsById.values()].flatMap((p) =>
            (p.content as any[]).map(refId)
        );
        const sentencesQuery = this.SentenceModel.find({
            _id: { $in: sentenceIds },
        });
        if (session) sentencesQuery.session(session);
        const sentencesById = new Map<string, SentenceDocument>();
        for (const s of await sentencesQuery.exec()) {
            sentencesById.set(s._id.toString(), s);
        }

        return this.orderSpeechSentences(
            speeches,
            paragraphsById,
            sentencesById
        );
    }

    private orderSpeechSentences(
        speeches: SpeechDocument[],
        paragraphsById: Map<string, ParagraphDocument>,
        sentencesById: Map<string, SentenceDocument>
    ): {
        paragraphs: ParagraphDocument[];
        sentences: LoadedSentence[];
    } {
        const orderedParagraphs: ParagraphDocument[] = [];
        const snapshots: LoadedSentence[] = [];
        let position = 0;
        for (const speech of speeches) {
            const personalityId = speech.personality
                ? refId(speech.personality)
                : undefined;
            for (const pRef of speech.content ?? []) {
                const p = paragraphsById.get(refId(pRef));
                if (!p) continue;
                orderedParagraphs.push(p);
                let sequence = 0;
                for (const sRef of p.content as any[]) {
                    const sDoc = sentencesById.get(refId(sRef));
                    if (!sDoc) continue;
                    sequence += 1;
                    snapshots.push({
                        sentenceId: sDoc._id.toString(),
                        dataHash: sDoc.data_hash,
                        text: sDoc.content,
                        position,
                        paragraphDataHash: p.data_hash,
                        sentenceSequence: sequence,
                        speechId: speech._id.toString(),
                        paragraphId: p._id.toString(),
                        personalityId,
                        props: sDoc.props,
                        topics: sDoc.topics,
                    });
                    position += 1;
                }
            }
        }

        return { paragraphs: orderedParagraphs, sentences: snapshots };
    }

    private async buildNewContent(
        loaded: LoadedStructure,
        classified: ReturnType<DiffValidatorService["classifyForEditOnly"]>,
        newRevisionId: Types.ObjectId,
        session: ClientSession
    ): Promise<{
        newContentId: Types.ObjectId;
        hashRemaps: SentenceHashRemap[];
        sentenceTargetRemaps: SentenceTargetRemap[];
        sentenceDiff: Array<Record<string, unknown>>;
    }> {
        if (!loaded.speech) {
            throw new BadRequestException({
                statusCode: 400,
                message:
                    "Sentence editing is only supported for Speech content claims in this release",
                errorCode: "content-type-not-supported",
            });
        }

        const deleteIds = new Set(
            classified
                .filter((c) => c.intent === "delete")
                .map((c) => c.sourceSentenceIds[0])
        );
        const editById = new Map<
            string,
            { newText: string; oldDataHash: string }
        >();
        for (const c of classified) {
            if (c.intent !== "edit") continue;
            editById.set(c.sourceSentenceIds[0], {
                newText: c.newTexts[0],
                oldDataHash: c.sourceDataHashes[0],
            });
        }

        const hashRemaps: SentenceHashRemap[] = [];
        const sentenceTargetRemaps: SentenceTargetRemap[] = [];
        const sentenceDiff: Array<Record<string, unknown>> = [];

        const sentenceIdToSnapshot = new Map<
            string,
            PreviousSentenceSnapshot
        >();
        for (const s of loaded.sentences) {
            sentenceIdToSnapshot.set(s.sentenceId, s);
        }

        const newParagraphIds: Types.ObjectId[] = [];
        const sentenceDocsToInsert: any[] = [];
        const paragraphDocsToInsert: any[] = [];

        for (
            let paragraphPosition = 0;
            paragraphPosition < loaded.paragraphs.length;
            paragraphPosition++
        ) {
            const oldParagraph = loaded.paragraphs[paragraphPosition];
            const oldSentenceRefs = (oldParagraph.content as any[]).map((s) =>
                (s?._id ?? s).toString()
            );
            const newSentenceIds: Types.ObjectId[] = [];

            for (const oldSentenceId of oldSentenceRefs) {
                const snapshot = sentenceIdToSnapshot.get(oldSentenceId);
                if (!snapshot) continue;
                if (deleteIds.has(oldSentenceId)) {
                    sentenceDiff.push({
                        op: "delete",
                        paragraphPosition,
                        oldHash: snapshot.dataHash,
                        oldLength: snapshot.text.length,
                    });
                    continue;
                }
                const edit = editById.get(oldSentenceId);

                if (edit) {
                    const newHash = this.hash.computeSentenceHash(
                        snapshot.paragraphDataHash,
                        snapshot.sentenceSequence,
                        edit.newText
                    );
                    if (newHash === edit.oldDataHash) {
                        throw new BadRequestException({
                            statusCode: 400,
                            message: "An edit produced an identical hash",
                            errorCode: "intent-mismatch",
                        });
                    }
                    const newSentenceId = new Types.ObjectId();
                    sentenceDocsToInsert.push({
                        _id: newSentenceId,
                        type: "sentence",
                        data_hash: newHash,
                        props: { id: snapshot.sentenceSequence },
                        content: edit.newText,
                        claimRevisionId: newRevisionId,
                    });
                    newSentenceIds.push(newSentenceId);
                    hashRemaps.push({
                        oldDataHash: edit.oldDataHash,
                        newDataHash: newHash,
                    });
                    sentenceTargetRemaps.push({
                        oldSentenceId,
                        newSentenceId,
                    });
                    // Redacted diff: hash transition + position + length
                    // delta only. No plaintext (full or partial) retained,
                    // per spec 2208 US6 / data-minimization policy.
                    sentenceDiff.push({
                        op: "edit",
                        paragraphPosition,
                        oldHash: edit.oldDataHash,
                        newHash,
                        oldLength: snapshot.text.length,
                        newLength: edit.newText.length,
                    });
                } else {
                    newSentenceIds.push(new Types.ObjectId(oldSentenceId));
                }
            }

            // A paragraph whose sentences were all deleted is dropped.
            if (newSentenceIds.length === 0) continue;

            const newParagraphId = new Types.ObjectId();
            paragraphDocsToInsert.push({
                _id: newParagraphId,
                type: "paragraph",
                data_hash: oldParagraph.data_hash,
                props: oldParagraph.props,
                content: newSentenceIds,
                claimRevisionId: newRevisionId,
            });
            newParagraphIds.push(newParagraphId);
        }

        // Bulk-insert all new sentences + paragraphs in two round-trips
        // (O(1) per collection regardless of edit count) inside the
        // existing transaction session. Speech doc stays a single save.
        if (sentenceDocsToInsert.length > 0) {
            await this.SentenceModel.insertMany(sentenceDocsToInsert, {
                session,
            });
        }
        if (paragraphDocsToInsert.length > 0) {
            await this.ParagraphModel.insertMany(paragraphDocsToInsert, {
                session,
            });
        }

        const newSpeech = new this.SpeechModel({
            type: "speech",
            content: newParagraphIds,
            personality: loaded.speech.personality,
            claimRevisionId: newRevisionId,
        });
        await newSpeech.save({ session });

        return {
            newContentId: newSpeech._id,
            hashRemaps,
            sentenceTargetRemaps,
            sentenceDiff,
        };
    }

    // A debate is edited in place instead of cloned into a new revision:
    // the transcriber, the collaborative editor and `getByContentId` all
    // address the debate by its id, so it must keep its revision and its
    // speeches. Each edited sentence becomes a new Sentence doc swapped into
    // its paragraph and each deleted one is pulled from it; old docs are
    // kept for audit, as in the Speech flow.
    private async commitDebate(
        loaded: LoadedStructure,
        debate: DebateDocument,
        payload: ClaimEditCommitRequestDto,
        session: ClientSession
    ): Promise<ClaimEditCommitResponseDto> {
        if (this.diffMetadata(loaded.revision, payload).length > 0) {
            throw new BadRequestException({
                statusCode: 400,
                message: "Metadata editing is not supported for debates",
                errorCode: "content-type-not-supported",
            });
        }

        const classified = this.diffValidator.classifyForEditOnly(
            loaded.sentences,
            payload.sentenceOps ?? []
        );
        const changes = classified.filter((c) => c.intent !== "noop");
        if (changes.length === 0) {
            throw new BadRequestException({
                statusCode: 400,
                message: "No changes detected",
                errorCode: "no-op",
            });
        }

        await this.assertDeletable(loaded, classified, session);

        // New text per changed sentence; null marks a deletion.
        const newTextById = new Map<string, string | null>(
            changes.map((c) => [
                c.sourceSentenceIds[0],
                c.intent === "delete" ? null : c.newTexts[0],
            ])
        );
        const deletions: LoadedSentence[] = [];
        const swaps: Array<{
            snapshot: LoadedSentence;
            newSentenceId: Types.ObjectId;
        }> = [];
        const hashRemaps: SentenceHashRemap[] = [];
        const sentenceTargetRemaps: SentenceTargetRemap[] = [];
        const sentenceDiff: Array<Record<string, unknown>> = [];
        const sentenceDocsToInsert: any[] = [];

        for (const snapshot of loaded.sentences) {
            const newText = newTextById.get(snapshot.sentenceId);
            if (newText === undefined) continue;
            if (newText === null) {
                deletions.push(snapshot);
                sentenceDiff.push({
                    op: "delete",
                    speechId: snapshot.speechId,
                    oldHash: snapshot.dataHash,
                    oldLength: snapshot.text.length,
                });
                continue;
            }
            const newHash = this.hash.computeSentenceHash(
                snapshot.paragraphDataHash,
                snapshot.sentenceSequence,
                newText
            );
            if (newHash === snapshot.dataHash) {
                throw new BadRequestException({
                    statusCode: 400,
                    message: "An edit produced an identical hash",
                    errorCode: "intent-mismatch",
                });
            }
            const newSentenceId = new Types.ObjectId();
            sentenceDocsToInsert.push({
                _id: newSentenceId,
                type: "sentence",
                data_hash: newHash,
                props: snapshot.props,
                content: newText,
                topics: snapshot.topics,
                claimRevisionId: loaded.revision._id,
            });
            swaps.push({ snapshot, newSentenceId });
            hashRemaps.push({
                oldDataHash: snapshot.dataHash,
                newDataHash: newHash,
            });
            sentenceTargetRemaps.push({
                oldSentenceId: snapshot.sentenceId,
                newSentenceId,
            });
            // Redacted diff, no plaintext: see buildNewContent.
            sentenceDiff.push({
                op: "edit",
                speechId: snapshot.speechId,
                oldHash: snapshot.dataHash,
                newHash,
                oldLength: snapshot.text.length,
                newLength: newText.length,
            });
        }

        if (sentenceDocsToInsert.length > 0) {
            await this.SentenceModel.insertMany(sentenceDocsToInsert, {
                session,
            });
        }

        // Matches only while the paragraph still holds the old sentence, so
        // a concurrent change of the same sentence aborts the transaction.
        for (const { snapshot, newSentenceId } of swaps) {
            const result = await this.ParagraphModel.updateOne(
                {
                    _id: new Types.ObjectId(snapshot.paragraphId),
                    content: new Types.ObjectId(snapshot.sentenceId),
                },
                { $set: { "content.$": newSentenceId } },
                { session }
            );
            if (result.matchedCount === 0) {
                throw this.sentenceConflict(loaded);
            }
        }
        await this.pullDeletedSentences(loaded, deletions, session);

        await this.updateTranscriptTurnTexts(
            loaded,
            debate,
            newTextById,
            session
        );

        const claimId = loaded.claim._id as Types.ObjectId;
        const cascadeCounts = await this.cascade.applyOneToOneRemaps(
            hashRemaps,
            sentenceTargetRemaps,
            claimId,
            session
        );

        const historyEntry = await this.writeHistory(
            claimId.toString(),
            loaded.revision,
            loaded.revision,
            [],
            sentenceDiff,
            session
        );

        this.logger.log(
            `Debate commit success — claimId=${claimId} ` +
                `sentenceHashRemaps=${hashRemaps.length} ` +
                `reviewTasksUpdated=${cascadeCounts.reviewTasksUpdated} ` +
                `claimReviewsUpdated=${cascadeCounts.claimReviewsUpdated} ` +
                `commentsUpdated=${cascadeCounts.commentsUpdated}`
        );

        return {
            newRevisionId: loaded.revision._id.toString(),
            newSlug: loaded.claim.slug,
            historyEntryId: historyEntry._id.toString(),
            sentenceHashMap: hashRemaps,
            cascadeSummary: cascadeCounts,
        };
    }

    // Keeps the text of the approved transcript turn behind each edited
    // speech in sync. The edited sentence is replaced where it appears in
    // the turn text; when it is not found verbatim (the parser normalizes
    // whitespace), the text is rebuilt from the speech's sentences.
    private async updateTranscriptTurnTexts(
        loaded: LoadedStructure,
        debate: DebateDocument,
        newTextById: Map<string, string | null>,
        session: ClientSession
    ) {
        const editedSpeechIds = new Set(
            loaded.sentences
                .filter((s) => newTextById.has(s.sentenceId))
                .map((s) => s.speechId)
        );

        for (const turn of debate.transcriptTurns ?? []) {
            const speechId = turn.speech.toString();
            if (
                turn.status !== TranscriptTurnStatus.Approved ||
                !editedSpeechIds.has(speechId)
            ) {
                continue;
            }
            const speechSentences = loaded.sentences.filter(
                (s) => s.speechId === speechId
            );
            const text =
                this.patchTurnText(turn.text, speechSentences, newTextById) ??
                this.joinSentences(speechSentences, newTextById);

            await this.DebateModel.updateOne(
                { _id: debate._id, "transcriptTurns._id": turn._id },
                { $set: { "transcriptTurns.$.text": text } },
                { session }
            );
        }
    }

    // Replaces or drops each edited sentence in the turn text. Sentences are
    // in spoken order, so each one is searched for after the previous match.
    // Returns null when an edited sentence is not found verbatim.
    private patchTurnText(
        turnText: string,
        speechSentences: LoadedSentence[],
        newTextById: Map<string, string | null>
    ): string | null {
        let text = turnText;
        let cursor = 0;
        for (const s of speechSentences) {
            const index = text.indexOf(s.text, cursor);
            const newText = newTextById.get(s.sentenceId);
            if (newText === undefined) {
                if (index !== -1) cursor = index + s.text.length;
                continue;
            }
            if (index === -1) return null;
            if (newText === null) {
                // Drops the sentence with the spaces that followed it.
                const after = text
                    .slice(index + s.text.length)
                    .replace(/^[ \t]+/, "");
                let before = text.slice(0, index);
                if (after === "" || after.startsWith("\n")) {
                    before = trimTrailingBlanks(before);
                }
                text = before + after;
                cursor = before.length;
                continue;
            }
            text =
                text.slice(0, index) +
                newText +
                text.slice(index + s.text.length);
            cursor = index + newText.length;
        }
        return text;
    }

    private joinSentences(
        sentences: LoadedSentence[],
        newTextById: Map<string, string | null>
    ): string {
        const paragraphs: string[][] = [];
        let lastParagraphId: string | undefined;
        for (const s of sentences) {
            const newText = newTextById.get(s.sentenceId);
            if (newText === null) continue;
            if (s.paragraphId !== lastParagraphId) paragraphs.push([]);
            lastParagraphId = s.paragraphId;
            paragraphs[paragraphs.length - 1].push(newText ?? s.text);
        }
        return paragraphs.map((p) => p.join(" ")).join("\n\n");
    }

    // Pulls deleted sentences from their paragraphs, and paragraphs left
    // empty from their speech. assertDeletable keeps every speech non-empty.
    private async pullDeletedSentences(
        loaded: LoadedStructure,
        deletions: LoadedSentence[],
        session: ClientSession
    ) {
        const deletedIds = new Set(deletions.map((s) => s.sentenceId));
        const emptiedParagraphs = new Map<string, string>();
        for (const snapshot of deletions) {
            const result = await this.ParagraphModel.updateOne(
                {
                    _id: new Types.ObjectId(snapshot.paragraphId),
                    content: new Types.ObjectId(snapshot.sentenceId),
                },
                {
                    $pull: {
                        content: new Types.ObjectId(snapshot.sentenceId),
                    },
                },
                { session }
            );
            if (result.matchedCount === 0) {
                throw this.sentenceConflict(loaded);
            }
            const paragraphEmptied = loaded.sentences.every(
                (s) =>
                    s.paragraphId !== snapshot.paragraphId ||
                    deletedIds.has(s.sentenceId)
            );
            if (paragraphEmptied) {
                emptiedParagraphs.set(snapshot.paragraphId, snapshot.speechId);
            }
        }
        for (const [paragraphId, speechId] of emptiedParagraphs) {
            await this.SpeechModel.updateOne(
                { _id: new Types.ObjectId(speechId) },
                { $pull: { content: new Types.ObjectId(paragraphId) } },
                { session }
            );
        }
    }

    // Refuses deletions that would leave a speech without sentences or a
    // published review pointing at a sentence that is gone.
    private async assertDeletable(
        loaded: LoadedStructure,
        classified: ReturnType<DiffValidatorService["classifyForEditOnly"]>,
        session: ClientSession
    ) {
        const deletedIds = new Set(
            classified
                .filter((c) => c.intent === "delete")
                .map((c) => c.sourceSentenceIds[0])
        );
        if (deletedIds.size === 0) return;

        const remainingBySpeech = new Map<string, number>();
        for (const s of loaded.sentences) {
            const kept = deletedIds.has(s.sentenceId) ? 0 : 1;
            remainingBySpeech.set(
                s.speechId,
                (remainingBySpeech.get(s.speechId) ?? 0) + kept
            );
        }
        if ([...remainingBySpeech.values()].includes(0)) {
            throw new BadRequestException({
                statusCode: 400,
                message: "A speech must keep at least one sentence",
                errorCode: "speech-would-be-empty",
            });
        }

        const deletedHashes = loaded.sentences
            .filter((s) => deletedIds.has(s.sentenceId))
            .map((s) => s.dataHash);
        const published = await this.cascade.findPublishedHashes(
            deletedHashes,
            loaded.claim._id as Types.ObjectId,
            session
        );
        if (published.length > 0) {
            throw new BadRequestException({
                statusCode: 400,
                message:
                    "Sentences with a published review cannot be deleted",
                errorCode: "sentence-has-review",
            });
        }
    }

    private sentenceConflict(loaded: LoadedStructure) {
        return new ConflictException({
            statusCode: 409,
            message: "Sentence has been modified by another user",
            currentRevisionId: loaded.revision._id.toString(),
        });
    }

    private assertBaseRevision(claim: ClaimDocument, submittedBase: string) {
        const currentId = (claim.latestRevision as any)?._id?.toString();
        if (currentId !== submittedBase) {
            throw new ConflictException({
                statusCode: 409,
                message: "Claim has been modified by another user",
                currentRevisionId: currentId,
            });
        }
    }

    private diffMetadata(
        previous: ClaimRevisionDocument,
        payload: ClaimEditCommitRequestDto
    ): MetadataChangeEntry[] {
        const changes: MetadataChangeEntry[] = [];
        const md = payload.metadata;
        if (!md) return changes;

        if (md.title !== undefined && md.title.trim() !== previous.title) {
            changes.push({
                field: "title",
                from: previous.title,
                to: md.title.trim(),
            });
        }
        if (md.date !== undefined) {
            const newDate = new Date(md.date);
            const prevDate =
                previous.date instanceof Date
                    ? previous.date
                    : new Date(previous.date as any);
            if (newDate.getTime() !== prevDate.getTime()) {
                changes.push({
                    field: "date",
                    from: prevDate.toISOString(),
                    to: newDate.toISOString(),
                });
            }
        }
        return changes;
    }

    private async cloneRevisionWithMetadata(
        previous: ClaimRevisionDocument,
        claimId: Types.ObjectId,
        newRevisionId: Types.ObjectId,
        newContentId: Types.ObjectId | any,
        payload: ClaimEditCommitRequestDto,
        session: ClientSession
    ): Promise<ClaimRevisionDocument> {
        const prevObj = previous.toObject();
        const newTitle = payload.metadata?.title?.trim() ?? prevObj.title;
        const newDate = payload.metadata?.date
            ? new Date(payload.metadata.date)
            : prevObj.date;

        const titleChanged =
            payload.metadata?.title?.trim() !== undefined &&
            payload.metadata.title.trim() !== prevObj.title;
        const newSlug = titleChanged
            ? slugify(newTitle, { lower: true, strict: true })
            : prevObj.slug;

        const next = new this.ClaimRevisionModel({
            _id: newRevisionId,
            title: newTitle,
            slug: newSlug,
            contentId: newContentId,
            contentModel: prevObj.contentModel,
            date: newDate,
            claimId,
            personalities: prevObj.personalities,
        });
        await next.save({ session });
        return next;
    }

    private async writeHistory(
        claimId: string,
        previous: ClaimRevisionDocument,
        next: ClaimRevisionDocument,
        metadataChanges: MetadataChangeEntry[],
        sentenceDiff: Array<Record<string, unknown>>,
        session: ClientSession
    ) {
        const userId = this.req.user?._id;
        const params = this.historyService.getHistoryParams(
            claimId,
            TargetModel.Claim,
            userId,
            HistoryType.Update,
            {
                kind: "admin-claim-edit",
                title: next.title,
                metadataDiff: metadataChanges,
                sentenceDiff,
                previousRevisionId: previous._id.toString(),
                newRevisionId: next._id.toString(),
            } as any,
            { revisionId: previous._id.toString() } as any
        );

        return this.historyService.createHistory(params, session);
    }
}
