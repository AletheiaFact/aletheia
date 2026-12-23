import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import * as mongoose from "mongoose";
import { HOUSES } from "../../pipeline/types";
import type { House } from "../../pipeline/types";

export type CongressSpeechDocument = CongressSpeech & mongoose.Document;

@Schema({ timestamps: true, collection: "congressspeeches" })
export class CongressSpeech {
    @Prop({ type: String, required: true, enum: HOUSES })
    house: House;

    @Prop({ required: true })
    externalId: string;

    @Prop({ required: true })
    memberExternalId: string;

    @Prop({ required: true })
    memberName: string;

    /** Party and state on the day of the speech. */
    @Prop({ required: true })
    party: string;

    @Prop({ required: true })
    state: string;

    @Prop({ required: true })
    startedAt: Date;

    @Prop({ required: false })
    publishedAt?: Date;

    /** When the speech first arrived here already classified. */
    @Prop({ required: true })
    processedAt: Date;

    @Prop({ required: false })
    sessionType?: string;

    @Prop({ required: true })
    sourceUrl: string;

    @Prop({ required: true })
    pipelineVersion: string;

    @Prop({ type: [[String]], required: true })
    paragraphs: string[][];

    /** Checkable sentences only; `sentenceCount` counts all of them. */
    @Prop({
        type: [{ _id: false, index: Number, text: String, score: Number }],
        required: true,
    })
    sentences: { index: number; text: string; score: number }[];

    @Prop({ required: true })
    sentenceCount: number;

    @Prop({ required: true })
    checkableCount: number;

    /** Indexes of the sentences that have a filed draft. */
    @Prop({ type: [Number], default: [] })
    filedSentences: number[];

    @Prop({ required: true })
    contentHash: string;

    @Prop({ required: true })
    recordHash: string;

    /** The claim made from this speech. Its text cannot change after that. */
    @Prop({
        type: mongoose.Schema.Types.ObjectId,
        required: false,
        ref: "Claim",
    })
    claimId?: mongoose.Types.ObjectId;

    /** Set while one request creates the claim. */
    @Prop({ required: false })
    reservedUntil?: Date;
}

export const CongressSpeechSchema =
    SchemaFactory.createForClass(CongressSpeech);
CongressSpeechSchema.index({ house: 1, externalId: 1 }, { unique: true });
CongressSpeechSchema.index({ house: 1, memberExternalId: 1 });
CongressSpeechSchema.index({ startedAt: 1 });
