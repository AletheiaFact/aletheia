import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import * as mongoose from "mongoose";
import { User } from "../../../users/mongo/schemas/user.schema";
import { M2M } from "../../../entities/m2m.entity";
import { HistoryType, TargetModel } from "../../types/history.enums";

export type HistoryDocument = History & mongoose.Document;

export { HistoryType, TargetModel };

export type Details = {
    after: any;
    before: any;
};

@Schema({ toObject: { virtuals: true }, toJSON: { virtuals: true }, timestamps: true })
export class History {
    @Prop({
        type: mongoose.Types.ObjectId,
        required: true,
        refPath: "onModel",
    })
    targetId: mongoose.Types.ObjectId;

    @Prop({
        type: String,
        required: true,
    })
    targetModel: TargetModel;

    @Prop({
        type: mongoose.Schema.Types.Mixed,
        required: false,
    })
    user: User | M2M | mongoose.Types.ObjectId | mongoose.Types.ObjectId[] | string | null;

    @Prop({
        type: String,
        required: true,
    })
    type: HistoryType; //TODO: Validate if details field(after, before) it's optional or required based on type

    @Prop({
        type: Object,
        required: true,
    })
    details: Details;

    @Prop({
        type: Date,
        required: true,
    })
    date: Date;
}

export const HistorySchema = SchemaFactory.createForClass(History);
