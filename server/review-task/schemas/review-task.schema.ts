import * as mongoose from "mongoose";
import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import type { Machine } from "../dto/create-review-task.dto";
import {
    ReportModelEnum,
    ReviewTaskTypeEnum,
    TaskOriginEnum,
} from "../../types/enums";
import { NameSpaceEnum } from "../../auth/name-space/schemas/name-space.schema";
import { METHODOLOGY_IDS } from "../../../lib/classification-methodology";

export type ReviewTaskDocument = ReviewTask &
    mongoose.Document & { content: any };

@Schema({
    toObject: { virtuals: true },
    toJSON: { virtuals: true },
    timestamps: true,
})
export class ReviewTask {
    @Prop({ type: Object, required: true })
    machine: Machine;

    @Prop({ unique: true, required: true })
    data_hash: string;

    @Prop({
        type: String,
        required: true,
        validate: {
            validator: (v: string) => {
                return Object.values(ReportModelEnum).includes(
                    v as ReportModelEnum
                );
            },
        },
        message: (tag: { value: string }) =>
            `${tag} is not a valid report type.`,
    })
    reportModel: ReportModelEnum;

    @Prop({
        type: String,
        required: false,
        enum: [...METHODOLOGY_IDS],
    })
    classificationMethodology?: string;

    // Set only when a pipeline, not a person, put the task in the queue.
    @Prop({ type: String, required: false, enum: Object.values(TaskOriginEnum) })
    origin?: TaskOriginEnum;

    @Prop({ default: NameSpaceEnum.Main, required: true })
    nameSpace: string;

    @Prop({
        type: mongoose.Types.ObjectId,
        required: true,
        refPath: "onModel",
    })
    target: mongoose.Types.ObjectId;

    @Prop({
        type: String,
        required: true,
        validate: {
            validator: (v: string) => {
                return Object.values(ReviewTaskTypeEnum).includes(
                    v as ReviewTaskTypeEnum
                );
            },
        },
        message: (tag: { value: string }) =>
            `${tag} is not a valid review task type.`,
    })
    reviewTaskType: ReviewTaskTypeEnum;
}

const ReviewTaskSchemaRaw = SchemaFactory.createForClass(ReviewTask);

ReviewTaskSchemaRaw.virtual("content", {
    ref: () => ["Claim", "Source"],
    localField: "target",
    foreignField: "_id",
});

ReviewTaskSchemaRaw.virtual("reviews", {
    ref: "ClaimReview",
    localField: "data_hash",
    foreignField: "data_hash",
});

export const ReviewTaskSchema = ReviewTaskSchemaRaw;
