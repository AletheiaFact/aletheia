import type { ReportModelEnum, ReviewTaskTypeEnum } from "../types/enums";
import type { Machine } from "../review-task/dto/create-review-task.dto";

/** Backend-neutral surface of the review-task-queue service (foundation doc §4.1). */
export type IReviewTaskQueueService = {
    transitionAtomically(
        filter: Record<string, any>,
        update: Record<string, any>,
        sort?: Record<string, 1 | -1>
    ): Promise<any>;
    updateAtomically(
        filter: Record<string, any>,
        update: Record<string, any>
    ): Promise<any>;
    enqueueUnassigned(reviewTask: {
        data_hash: string;
        reportModel: ReportModelEnum;
        reviewTaskType: ReviewTaskTypeEnum;
        nameSpace: string;
        target: string;
        machine: Machine;
    }): Promise<boolean>;
    createAssigned(reviewTask: {
        data_hash: string;
        reportModel: ReportModelEnum;
        reviewTaskType: ReviewTaskTypeEnum;
        nameSpace: string;
        target: string;
        machine: Machine;
        classificationMethodology?: string;
    }): Promise<any>;
    findOldest(
        filter: Record<string, any>,
        page?: number,
        pageSize?: number
    ): Promise<any[]>;
    countMatching(filter: Record<string, any>): Promise<number>;
    publishSubmitted(reviewTaskId: string): Promise<any>;
};
