import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Personality } from "../../../personality/mongo/schemas/personality.schema";
import * as mongoose from "mongoose";
import { softDeletePlugin } from "mongoose-softdelete-typescript";
import type { ReportDocument } from "../../../report/mongo/schemas/report.schema";
import { ReportModelEnum } from "../../../types/enums";
import { NameSpaceEnum } from "../../../auth/name-space/mongo/schemas/name-space.schema";
import { User } from "../../../users/mongo/schemas/user.schema";

export type ClaimReviewDocument = ClaimReview & mongoose.Document;

@Schema({
    toObject: { virtuals: true },
    toJSON: { virtuals: true },
    timestamps: true,
})
export class ClaimReview {
    @Prop({
        type: mongoose.Types.ObjectId,
        required: false,
        ref: "Personality",
    })
    personality: Personality;

    @Prop({
        type: mongoose.Types.ObjectId,
        required: false,
        ref: "Source",
    })
    target: mongoose.Types.ObjectId;

    @Prop({
        type: [mongoose.Schema.Types.ObjectId],
        required: true,
        ref: "User",
    })
    usersId: User[] | mongoose.Types.ObjectId[];

    @Prop({ required: true })
    data_hash: string;

    @Prop({
        type: mongoose.Types.ObjectId,
        required: true,
        ref: "Report",
    })
    report: ReportDocument;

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

    @Prop({ required: true })
    date: Date;

    @Prop({ required: true })
    isPublished: boolean;

    @Prop({ type: Boolean, default: false, required: true })
    isHidden: boolean;

    @Prop({ type: Boolean, default: false, required: true })
    isPartialReview: boolean;

    @Prop({ default: NameSpaceEnum.Main, required: true })
    nameSpace: string;

    @Prop({ required: true, type: String })
    targetModel: string;
}

const ClaimReviewSchemaRaw = SchemaFactory.createForClass(ClaimReview);

ClaimReviewSchemaRaw.pre("find", function () {
    this.populate("report");
});

ClaimReviewSchemaRaw.virtual("sources", {
    ref: "Source",
    localField: "_id",
    foreignField: "targetId",
});

ClaimReviewSchemaRaw.virtual("claims", {
    ref: "Claim",
    localField: "target",
    foreignField: "_id",
});

ClaimReviewSchemaRaw.plugin(softDeletePlugin);

export const ClaimReviewSchema = ClaimReviewSchemaRaw;
