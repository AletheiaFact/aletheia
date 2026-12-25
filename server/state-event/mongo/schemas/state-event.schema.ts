import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import * as mongoose from "mongoose";
import { Claim } from "../../../claim/mongo/schemas/claim.schema";
import { ReviewTask } from "../../../review-task/mongo/schemas/review-task.schema";
import { TypeModel } from "../../types/state-event.enums";

export type StateEventDocument = StateEvent & mongoose.Document;

export { TypeModel };

@Schema({
    toObject: { virtuals: true },
    toJSON: { virtuals: true },
    timestamps: true,
})
export class StateEvent {
    @Prop({
        type: mongoose.Types.ObjectId,
        required: true,
        refPath: "Claim",
    })
    claimId: Claim;

    @Prop({
        type: String,
        required: true,
    })
    type: TypeModel;

    @Prop({
        type: mongoose.Types.ObjectId,
        required: false,
        ref: "ReviewTask",
    })
    taskId: ReviewTask;

    @Prop({
        type: Boolean,
        required: true,
    })
    draft: boolean;

    @Prop({
        type: Date,
        required: true,
    })
    date: mongoose.Date;
}

export const StateEventSchema = SchemaFactory.createForClass(StateEvent);
