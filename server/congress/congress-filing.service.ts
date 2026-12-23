import {
    BadRequestException,
    ConflictException,
    Inject,
    Injectable,
    NotFoundException,
} from "@nestjs/common";
import { NameSpaceEnum } from "../auth/name-space/schemas/name-space.schema";
import { deriveClaimSlug } from "../claim/shared/claim.rules";
import type { IClaimService } from "../interfaces/claim.service.interface";
import type {
    FiledDraft,
    ICongressService,
    StoredSpeech,
} from "../interfaces/congress.service.interface";
import {
    buildClaimContext,
    collectSentences,
    sentencePersonalityId,
} from "../mcp/review-workflow/machine";
import { toStored } from "../mcp/review-workflow/review-log";
import { ReviewTaskQueueService } from "../review-task/review-task-queue.service";
import {
    ContentModelEnum,
    ReportModelEnum,
    ReviewTaskTypeEnum,
    TaskOriginEnum,
} from "../types/enums";
import { toError } from "../util/error-handling";
import type { DraftRecord } from "./pipeline/types";
import { speechTitle } from "./shared/congress.rules";

export interface FiledDraftResult extends FiledDraft {
    /** False when this sentence already had a filed draft. */
    created: boolean;
}

/** Speeches by one member in the same minute that get a numbered title. */
const MAX_SAME_TITLE = 20;

/**
 * Puts a drafted check in the review queue. The task is `unassigned` and
 * names nobody: a person takes it, edits it and sends it through cross-check
 * and review like any other.
 */
@Injectable()
export class CongressFilingService {
    constructor(
        @Inject("CongressService")
        private readonly congress: ICongressService,
        @Inject("ClaimService")
        private readonly claims: IClaimService,
        private readonly queue: ReviewTaskQueueService
    ) {}

    async file(draft: DraftRecord): Promise<FiledDraftResult> {
        const speech = await this.congress.findSpeech(
            draft.house,
            draft.speechExternalId
        );
        if (!speech) {
            throw new NotFoundException(
                `Speech ${draft.house}/${draft.speechExternalId} not found`
            );
        }
        const filed = await this.congress.findFiledDraft(
            speech._id,
            draft.sentenceIndex
        );
        if (filed) return { ...filed, created: false };

        const sentence = speech.sentences.find(
            ({ index }) => index === draft.sentenceIndex
        );
        if (!sentence) {
            throw new BadRequestException(
                `Sentence ${draft.sentenceIndex} is not a checkable sentence of this speech`
            );
        }
        // Before the claim is created, so a bad draft leaves nothing behind.
        const reviewForm = this.reviewForm(draft, speech.sourceUrl);
        const personality = await this.linkedPersonality(speech);

        const claimId =
            speech.claimId ?? (await this.createClaim(speech, personality));
        const claim = await this.claims
            .getById(claimId, NameSpaceEnum.Main)
            .catch((error) => {
                if (error instanceof NotFoundException) return null;
                throw error;
            });
        if (!claim) {
            throw new ConflictException(
                `Claim ${claimId} of this speech was hidden or deleted`
            );
        }
        const target = collectSentences(claim.content)[draft.sentenceIndex];
        if (target?.text !== sentence.text) {
            throw new ConflictException(
                `Sentence ${draft.sentenceIndex} of claim ${claimId} is no longer the text of the speech`
            );
        }

        await this.enqueue(claim, claimId, target.dataHash, reviewForm);
        const result = { claimId, dataHash: target.dataHash };
        await this.congress.recordFiledDraft(speech._id, draft, result);
        return { ...result, created: true };
    }

    /** The draft as the web form stores it, official page included. */
    private reviewForm(draft: DraftRecord, sourceUrl: string) {
        const sources = draft.sources.map(({ href, field, quotedText }) => ({
            href,
            field,
            quotedText,
        }));
        if (!sources.some(({ href }) => href === sourceUrl)) {
            sources.unshift({
                href: sourceUrl,
                field: undefined,
                quotedText: undefined,
            });
        }
        try {
            return {
                ...toStored({
                    summary: draft.summary,
                    questions: draft.questions,
                    report: draft.report,
                    verification: draft.verification,
                    sources,
                }),
                classification: draft.classification ?? "",
            };
        } catch (error) {
            throw new BadRequestException(toError(error).message);
        }
    }

    private async linkedPersonality(speech: StoredSpeech): Promise<string> {
        const member = await this.congress.findMember(
            speech.house,
            speech.memberExternalId
        );
        if (
            !member?.personality ||
            !(await this.congress.isActivePersonality(member.personality))
        ) {
            throw new ConflictException(
                `Member ${speech.house}/${speech.memberExternalId} has no linked personality`
            );
        }
        return member.personality;
    }

    /** Creates the speech's claim, once however many requests ask for it. */
    private async createClaim(
        { _id, house, externalId }: StoredSpeech,
        personality: string
    ): Promise<string> {
        const speech = await this.congress.reserveForClaim(_id);
        if (!speech) {
            const current = await this.congress.findSpeech(house, externalId);
            if (current?.claimId) return current.claimId;
            throw new ConflictException(
                "Another request is creating the claim of this speech; try again"
            );
        }
        try {
            const claimId = await this.createOrAdoptClaim(speech, personality);
            await this.congress.setClaim(_id, claimId);
            return claimId;
        } catch (error) {
            await this.congress.releaseReservation(_id);
            throw error;
        }
    }

    private async createOrAdoptClaim(
        speech: StoredSpeech,
        personality: string
    ): Promise<string> {
        const base = speechTitle(speech);
        for (let copy = 1; copy <= MAX_SAME_TITLE; copy++) {
            const title = copy === 1 ? base : `${base} (${copy})`;
            try {
                const claim = await this.claims.create({
                    title,
                    segmentedContent: speech.paragraphs,
                    contentModel: ContentModelEnum.Speech,
                    date: speech.startedAt.toISOString(),
                    personalities: [personality],
                    sources: [speech.sourceUrl],
                    nameSpace: NameSpaceEnum.Main,
                });
                return String(claim._id);
            } catch (error) {
                if (!(error instanceof ConflictException)) throw error;
            }
            // The title is taken: by this same speech, if an earlier request
            // died before it could note the claim, or by another one.
            const existing = await this.claims
                .getByPersonalityIdAndClaimSlug(
                    personality,
                    deriveClaimSlug(title)
                )
                .catch(() => null);
            const isSameSpeech = existing?.sources?.some(
                ({ href }: { href: string }) => href === speech.sourceUrl
            );
            if (isSameSpeech) return String(existing._id);
        }
        throw new ConflictException(`No free title for "${base}"`);
    }

    private async enqueue(
        claim: any,
        claimId: string,
        dataHash: string,
        reviewForm: Record<string, unknown>
    ): Promise<void> {
        const context = buildClaimContext(
            [],
            claimId,
            sentencePersonalityId(claim, dataHash)
        );
        const inserted = await this.queue.enqueueUnassigned({
            data_hash: dataHash,
            reportModel: ReportModelEnum.FactChecking,
            reviewTaskType: ReviewTaskTypeEnum.Claim,
            nameSpace: NameSpaceEnum.Main,
            target: claimId,
            origin: TaskOriginEnum.AutomatedMonitoring,
            machine: {
                value: "unassigned",
                context: {
                    ...context,
                    reviewData: { ...context.reviewData, ...reviewForm },
                },
            } as any,
        });
        if (inserted) return;

        // Ours if an earlier request died before recording the draft.
        const [task] = await this.queue.findOldest({ data_hash: dataHash });
        const isOurs =
            task?.origin === TaskOriginEnum.AutomatedMonitoring &&
            String(task.target) === claimId;
        if (!isOurs) {
            throw new ConflictException(
                `A review task for sentence ${dataHash} already exists`
            );
        }
    }
}
