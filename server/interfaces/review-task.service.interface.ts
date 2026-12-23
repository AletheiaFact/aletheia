import type { EntityRef } from "./entity-ref.type";
import type {
    IListAllQuery,
    IPostProcess,
} from "../review-task/types/review-task.interfaces";
import type { CreateReviewTaskDTO } from "../review-task/dto/create-review-task.dto";
import type { UpdateReviewTaskDTO } from "../review-task/dto/update-review-task.dto";
import type { MethodologyId } from "../../lib/classification-methodology";
import type { SaveDraftDTO } from "../review-task/dto/save-draft.dto";
import type { ReviewTaskTypeEnum, ReportModelEnum } from "../types/enums";

/** Backend-neutral surface of the review-task service (foundation doc §4.1). */
export type IReviewTaskService = {
    getQueryObject(
        value: string,
        filterUser: Record<string, boolean | string>,
        startDate?: string,
        endDate?: string
    ): any;
    listAll(query: IListAllQuery): Promise<any[]>;
    postProcess(input0: IPostProcess): Promise<any>;
    getById(reviewTaskId: string): Promise<any>;
    resolveMethodologyForNewTask(requested?: string | null): any;
    _returnObjectId(data: any): any;
    _createCrossCheckingComment(
        comment: string,
        text: string,
        targetId: EntityRef
    ): Promise<any>;
    create(reviewTaskBody: CreateReviewTaskDTO): Promise<any>;
    update(
        data_hash: string,
        input1: UpdateReviewTaskDTO,
        nameSpace: string,
        reportModel: string,
        history?: boolean,
        classificationMethodology?: MethodologyId
    ): Promise<any>;
    saveDraft(data_hash: string, saveDraftBody: SaveDraftDTO): Promise<any>;
    getReviewTaskByDataHash(data_hash: string): Promise<any>;
    getReviewTasksByClaimId(targetId: string): Promise<any>;
    getReviewTaskByDataHashWithUsernames(data_hash: string): Promise<any>;
    count(query?: any): Promise<any>;
    countReviewTasksNotDeleted(
        value: string,
        filterUser: Record<string, boolean | string>,
        nameSpace: string,
        reviewTaskType: ReviewTaskTypeEnum,
        startDate?: string,
        endDate?: string
    ): Promise<number>;
    getEditorContentObject(
        schema: any,
        reportModel: ReportModelEnum | string,
        reviewTaskType: string
    ): Promise<any>;
    addComment(data_hash: string, comment: any): Promise<any>;
    deleteComment(data_hash: string, commentId: string): Promise<any>;
    getHtmlFromSchema(schema: any): Promise<any>;
    cascadeUpdateDataHash(
        oldHash: string,
        newHash: string,
        claimId: EntityRef,
        session: unknown
    ): Promise<number>;
};
