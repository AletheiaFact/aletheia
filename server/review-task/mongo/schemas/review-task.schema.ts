import * as mongoose from "mongoose";
import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import type { Machine } from "../../dto/create-review-task.dto";
import { ReportModelEnum, ReviewTaskTypeEnum } from "../../../types/enums";
import { NameSpaceEnum } from "../../../auth/name-space/mongo/schemas/name-space.schema";
import { METHODOLOGY_IDS } from "../../../../lib/classification-methodology";
import type {
    ActorRole,
    StageDurations,
} from "../../../../lib/review-task-metrics";

export type ReviewTaskDocument = ReviewTask &
    mongoose.Document & { content: any };

/**
 * One state change of a review task, copied from its `histories` row. See
 * StoredStateHistoryEntry in lib/review-task-metrics/stage-history.ts.
 */
@Schema({ _id: false })
export class StateHistoryEntry {
    @Prop({ type: String, default: null })
    from: string | null;

    @Prop({ type: String, required: true })
    to: string;

    @Prop({ type: Date, required: true })
    at: Date;

    @Prop({
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null,
    })
    byUserId: mongoose.Types.ObjectId | null;

    @Prop({ type: String, default: null })
    byRole: ActorRole | null;

    @Prop({
        type: mongoose.Schema.Types.ObjectId,
        ref: "History",
        default: null,
    })
    historyId: mongoose.Types.ObjectId | null;

    @Prop({ type: Boolean, required: true })
    chainGap: boolean;
}

// minimize: mongoose would drop an empty record (`dwellMs` of a task still
// in its first state) from a document it saves
@Schema({ _id: false, minimize: false })
export class StageDurationsRecord implements StageDurations {
    @Prop({ type: Object, required: true })
    dwellMs: Record<string, number>;

    @Prop({ type: Object, required: true })
    entries: Record<string, number>;

    @Prop({ type: Object, required: true })
    firstEnteredAtMs: Record<string, number>;

    @Prop({ type: Number, required: true })
    unattributedMs: number;
}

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

    /**
     * The task's state changes and the time spent in each state (#2492).
     * Both are derived from the task's `histories` rows and written only by
     * ReviewTaskStageHistoryService, after each row. Unset while the task
     * has no history row. `select: false`: a read returns them only when it
     * asks for them, so no existing response carries them.
     */
    @Prop({
        type: [SchemaFactory.createForClass(StateHistoryEntry)],
        default: undefined,
        select: false,
    })
    stateHistory?: StateHistoryEntry[];

    @Prop({
        type: SchemaFactory.createForClass(StageDurationsRecord),
        select: false,
    })
    stageDurations?: StageDurationsRecord;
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
