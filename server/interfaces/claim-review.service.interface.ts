import type { EntityRef } from "./entity-ref.type";
import type {
    IlistAll,
    IListAllQuery,
} from "../claim-review/types/claim-review.interfaces";

/** Backend-neutral surface of the claim-review service (foundation doc §4.1). */
export type IClaimReviewService = {
    listAll(params: IlistAll): Promise<any>;
    count(params: { query: IListAllQuery; topicId?: string }): Promise<number>;
    listDailyClaimReviews(query: Record<string, any>): Promise<any>;
    agreggateClassification(match: any): Promise<any>;
    getReviewStatsByClaimId(claimId: EntityRef): Promise<any>;
    findAllReviewsForCascadeDelete(claimId: string): Promise<any>;
    getReviewClassificationCountsByClaimId(claimId: EntityRef): Promise<any>;
    create(
        claimReview: any,
        data_hash: string,
        reportModel: string
    ): Promise<any>;
    getById(claimReviewId: string): Promise<any>;
    getReviewByDataHash(data_hash: string): Promise<any>;
    getReport(match: {
        personality: any;
        claim: any;
        data_hash: string;
    }): Promise<any>;
    delete(claimReviewId: string): Promise<any>;
    hideOrUnhideReview(
        _id: string,
        hide: boolean,
        description?: string
    ): Promise<any>;
    getHtmlFromSchema(schema: any, reportModel: string): any;
    personalityPostProcess(personality: any): Promise<any>;
    getBatchCountsByTopics(
        topicIds: string[],
        query: IListAllQuery,
        topicToHashesMap: Record<string, string[]>
    ): Promise<any>;
    cascadeUpdateDataHash(
        oldHash: string,
        newHash: string,
        claimId: EntityRef,
        session: unknown
    ): Promise<number>;
};
