import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import * as mongoose from "mongoose";
import { HOUSES } from "../../pipeline/types";
import type { House, MemberRecord } from "../../pipeline/types";

export type CongressMemberDocument = CongressMember & mongoose.Document;

@Schema({ timestamps: true, collection: "congressmembers" })
export class CongressMember {
    @Prop({ type: String, required: true, enum: HOUSES })
    house: House;

    @Prop({ required: true })
    externalId: string;

    @Prop({ required: true })
    name: string;

    @Prop({ required: false })
    fullName?: string;

    @Prop({ required: true })
    party: string;

    @Prop({ required: true })
    state: string;

    @Prop({ required: true })
    inOffice: boolean;

    @Prop({ required: false })
    wikidataId?: string;

    @Prop({ type: String, required: false })
    wikidataMatch?: MemberRecord["wikidataMatch"];

    @Prop({ required: false })
    profileUrl?: string;

    @Prop({
        type: mongoose.Schema.Types.ObjectId,
        required: false,
        ref: "Personality",
    })
    personality?: mongoose.Types.ObjectId;
}

export const CongressMemberSchema =
    SchemaFactory.createForClass(CongressMember);
CongressMemberSchema.index({ house: 1, externalId: 1 }, { unique: true });
CongressMemberSchema.index({ personality: 1 });
