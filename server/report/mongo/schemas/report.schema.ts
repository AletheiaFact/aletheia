import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { ClassificationEnum } from "../../../claim-review/dto/create-claim-review.dto";
import * as mongoose from "mongoose";
import { User } from "../../../users/mongo/schemas/user.schema";
import { ReportModelEnum } from "../../../types/enums";
import { METHODOLOGY_IDS } from "../../../../lib/classification-methodology";

export type ReportDocument = Report & mongoose.Document;

@Schema({
    toObject: { virtuals: true },
    toJSON: { virtuals: true },
    timestamps: true,
})
export class Report {
    @Prop({ required: true })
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
        type: mongoose.Types.ObjectId,
        required: true,
        ref: "User",
    })
    usersId: User[];

    @Prop({ required: true })
    summary: string;

    @Prop({ required: false })
    questions: string[];

    @Prop({ required: false })
    report: string;

    @Prop({ required: false })
    verification: string;

    @Prop({ required: true })
    sources: string[];

    @Prop({
        type: String,
        required: true,
        enum: ClassificationEnum,
    })
    classification: string;

    @Prop({
        type: String,
        required: false,
        enum: [...METHODOLOGY_IDS],
    })
    classificationMethodology?: string;
}

const ReportSchemaRaw = SchemaFactory.createForClass(Report);

ReportSchemaRaw.virtual("reviews", {
    ref: "ClaimReview",
    localField: "_id",
    foreignField: "report",
});

export const ReportSchema = ReportSchemaRaw;
