import { Inject, Injectable } from "@nestjs/common";
import type { ISentenceService } from "../../interfaces/sentence.service.interface";
import type { IParagraphService } from "../../interfaces/paragraph.service.interface";
import type { ISpeechService } from "../../interfaces/speech.service.interface";
import type { IUnattributedService } from "../../interfaces/unattributed.service.interface";
import type {
    ISpeech,
    IUnattributed,
} from "../../interfaces/claim-content.interface";
import { ContentModelEnum } from "../../types/enums";
import { SentenceHashService } from "../admin-editor/sentence-hash.service";
const nlp = require("compromise");
nlp.extend(require("compromise-sentences"));
nlp.extend(require("compromise-paragraphs"));

interface SegmentedText {
    text: string;
    paragraphs: { hashInput: unknown; getSentences: () => string[] }[];
}

@Injectable()
export class ParserService {
    constructor(
        @Inject("SpeechService") private speechService: ISpeechService,
        @Inject("ParagraphService")
        private paragraphService: IParagraphService,
        @Inject("SentenceService") private sentenceService: ISentenceService,
        @Inject("UnattributedService")
        private unattributedService: IUnattributedService,
        private hashService: SentenceHashService
    ) {}
    paragraphSequence: number;
    sentenceSequence: number;
    nlpOptions: object = { trim: true };

    /**
     * Parses a claim's content into paragraphs and sentences and stores them.
     * `content` is free text, split here, or paragraphs of sentences that the
     * caller already split: those are stored as given.
     */
    async parse(
        content: string | string[][],
        claimRevisionId: string | object,
        personality: string | null = null,
        contentModel = ContentModelEnum.Speech,
        { isDraft = false }: { isDraft?: boolean } = {}
    ): Promise<ISpeech | IUnattributed> {
        // Only set the flag on drafts so other content keeps its shape.
        const draftProps = isDraft ? { isDraft: true } : {};
        this.paragraphSequence = 0;
        this.sentenceSequence = 0;
        const result: Promise<any>[] = [];
        const { text, paragraphs } = Array.isArray(content)
            ? this.readSegments(content)
            : this.segment(content);

        paragraphs.forEach(({ hashInput, getSentences }) => {
            const paragraphId = this.createParagraphId();
            const sentences = getSentences();

            const paragraphDataHash = this.hashService.computeParagraphHash(
                this.paragraphSequence,
                text,
                hashInput
            );

            if (sentences && sentences.length) {
                return result.push(
                    this.paragraphService.create({
                        data_hash: paragraphDataHash,
                        props: {
                            id: paragraphId,
                        },
                        claimRevisionId: claimRevisionId,
                        content: sentences.map((sentence) =>
                            this.parseSentence(
                                sentence,
                                paragraphDataHash,
                                claimRevisionId,
                                draftProps
                            )
                        ),
                    })
                );
            }
        });

        return await Promise.all(result).then(
            (object: any[]): Promise<ISpeech | IUnattributed> => {
                if (contentModel === ContentModelEnum.Unattributed) {
                    return this.unattributedService.create({
                        content: object,
                    });
                }

                return this.speechService.create({
                    content: object,
                    claimRevisionId: claimRevisionId,
                    personality: personality || null,
                    ...draftProps,
                });
            }
        );
    }

    private segment(content: string): SegmentedText {
        const nlpContent = nlp(content);
        const paragraphs: SegmentedText["paragraphs"] = [];
        nlpContent.paragraphs().forEach((paragraph: any) => {
            paragraphs.push({
                hashInput: paragraph,
                getSentences: () =>
                    this.postProcessSentences(paragraph.sentences()),
            });
        });
        return { text: nlpContent.text(this.nlpOptions), paragraphs };
    }

    private readSegments(content: string[][]): SegmentedText {
        const paragraphs = content.map((sentences) => ({
            hashInput: sentences.join(" "),
            getSentences: () => sentences,
        }));
        return {
            text: paragraphs.map(({ hashInput }) => hashInput).join("\n\n"),
            paragraphs,
        };
    }

    postProcessSentences(sentences: any) {
        let newSentences: string[] = [];
        sentences.forEach((sentence: any) => {
            const sentenceText = sentence.text(this.nlpOptions);
            let semicolonSentences = sentenceText.split(";");
            if (sentenceText.includes(";")) {
                semicolonSentences = semicolonSentences.map(
                    (semicolonSentence: string, index: number) => {
                        return index !== semicolonSentences.length - 1
                            ? `${semicolonSentence};`.trim()
                            : semicolonSentence.trim();
                    }
                );
            }
            newSentences = newSentences.concat(semicolonSentences);
        });
        return newSentences;
    }

    parseSentence(
        sentenceContent: string,
        paragraphDataHash: string,
        claimRevisionId: string | object,
        draftProps: { isDraft?: boolean } = {}
    ) {
        const sentenceId = this.createSentenceId();
        const sentenceDataHash = this.hashService.computeSentenceHash(
            paragraphDataHash,
            this.sentenceSequence,
            sentenceContent
        );

        return this.sentenceService.create({
            data_hash: sentenceDataHash,
            props: {
                id: sentenceId,
            },
            content: sentenceContent,
            claimRevisionId: claimRevisionId,
            ...draftProps,
        });
    }

    createParagraphId() {
        this.paragraphSequence++;
        return this.paragraphSequence;
    }

    createSentenceId() {
        this.sentenceSequence++;
        return this.sentenceSequence;
    }
}
