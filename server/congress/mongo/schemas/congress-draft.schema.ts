import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import * as mongoose from "mongoose";
import type { DraftSource } from "../../pipeline/types";

export type CongressDraftDocument = CongressDraft & mongoose.Document;

/** Audit record of a draft put in the review queue. */
@Schema({ collection: "congressdrafts" })
export class CongressDraft {
    @Prop({
        type: mongoose.Schema.Types.ObjectId,
        required: true,
        ref: "CongressSpeech",
    })
    speech: mongoose.Types.ObjectId;

    @Prop({ required: true })
    sentenceIndex: number;

    @Prop({
        type: mongoose.Schema.Types.ObjectId,
        required: true,
        ref: "Claim",
    })
    claimId: mongoose.Types.ObjectId;

    @Prop({ required: true })
    data_hash: string;

    @Prop({ required: true })
    draftedBy: string;

    /** Label the drafter suggested, to compare with the published one. */
    @Prop({ required: false })
    suggestedClassification?: string;

    /** The review form keeps no source titles, so they are kept here. */
    @Prop({ type: [Object], default: [] })
    sources: DraftSource[];

    @Prop({ required: true })
    filedAt: Date;
}

export const CongressDraftSchema = SchemaFactory.createForClass(CongressDraft);
CongressDraftSchema.index({ speech: 1, sentenceIndex: 1 }, { unique: true });
CongressDraftSchema.index({ data_hash: 1 });
