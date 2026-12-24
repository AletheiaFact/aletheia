import { Injectable } from "@nestjs/common";
import type { IClaimReviewService } from "../../interfaces/claim-review.service.interface";
import { NotImplementedError } from "../../database/errors";

// Not ported yet: every method fails loudly with a 501 (foundation doc §1.5)
// so the application can boot on Postgres while the ports land.
@Injectable()
export class PostgresClaimReviewService implements IClaimReviewService {
    listAll(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "ClaimReviewService.listAll")
        );
    }

    count(..._args: any[]): Promise<number> {
        return Promise.reject(
            new NotImplementedError("postgres", "ClaimReviewService.count")
        );
    }

    listDailyClaimReviews(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "ClaimReviewService.listDailyClaimReviews"
            )
        );
    }

    agreggateClassification(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "ClaimReviewService.agreggateClassification"
            )
        );
    }

    getReviewStatsByClaimId(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "ClaimReviewService.getReviewStatsByClaimId"
            )
        );
    }

    findAllReviewsForCascadeDelete(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "ClaimReviewService.findAllReviewsForCascadeDelete"
            )
        );
    }

    getReviewClassificationCountsByClaimId(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "ClaimReviewService.getReviewClassificationCountsByClaimId"
            )
        );
    }

    create(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "ClaimReviewService.create")
        );
    }

    getById(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "ClaimReviewService.getById")
        );
    }

    getReviewByDataHash(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "ClaimReviewService.getReviewByDataHash"
            )
        );
    }

    getReport(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "ClaimReviewService.getReport")
        );
    }

    delete(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "ClaimReviewService.delete")
        );
    }

    hideOrUnhideReview(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "ClaimReviewService.hideOrUnhideReview"
            )
        );
    }

    getHtmlFromSchema(..._args: any[]): any {
        throw new NotImplementedError(
            "postgres",
            "ClaimReviewService.getHtmlFromSchema"
        );
    }

    personalityPostProcess(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "ClaimReviewService.personalityPostProcess"
            )
        );
    }

    getBatchCountsByTopics(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "ClaimReviewService.getBatchCountsByTopics"
            )
        );
    }

    cascadeUpdateDataHash(..._args: any[]): Promise<number> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "ClaimReviewService.cascadeUpdateDataHash"
            )
        );
    }
}
