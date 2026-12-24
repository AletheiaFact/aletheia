import { Injectable } from "@nestjs/common";
import type { IReviewTaskService } from "../../interfaces/review-task.service.interface";
import { NotImplementedError } from "../../database/errors";

// Not ported yet: every method fails loudly with a 501 (foundation doc §1.5)
// so the application can boot on Postgres while the ports land.
@Injectable()
export class PostgresReviewTaskService implements IReviewTaskService {
    getQueryObject(..._args: any[]): any {
        throw new NotImplementedError(
            "postgres",
            "ReviewTaskService.getQueryObject"
        );
    }

    listAll(..._args: any[]): Promise<any[]> {
        return Promise.reject(
            new NotImplementedError("postgres", "ReviewTaskService.listAll")
        );
    }

    postProcess(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "ReviewTaskService.postProcess")
        );
    }

    getById(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "ReviewTaskService.getById")
        );
    }

    resolveMethodologyForNewTask(..._args: any[]): any {
        throw new NotImplementedError(
            "postgres",
            "ReviewTaskService.resolveMethodologyForNewTask"
        );
    }

    _returnObjectId(..._args: any[]): any {
        throw new NotImplementedError(
            "postgres",
            "ReviewTaskService._returnObjectId"
        );
    }

    _createCrossCheckingComment(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "ReviewTaskService._createCrossCheckingComment"
            )
        );
    }

    create(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "ReviewTaskService.create")
        );
    }

    update(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "ReviewTaskService.update")
        );
    }

    saveDraft(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "ReviewTaskService.saveDraft")
        );
    }

    getReviewTaskByDataHash(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "ReviewTaskService.getReviewTaskByDataHash"
            )
        );
    }

    getReviewTasksByClaimId(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "ReviewTaskService.getReviewTasksByClaimId"
            )
        );
    }

    getReviewTaskByDataHashWithUsernames(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "ReviewTaskService.getReviewTaskByDataHashWithUsernames"
            )
        );
    }

    count(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "ReviewTaskService.count")
        );
    }

    countReviewTasksNotDeleted(..._args: any[]): Promise<number> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "ReviewTaskService.countReviewTasksNotDeleted"
            )
        );
    }

    getEditorContentObject(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "ReviewTaskService.getEditorContentObject"
            )
        );
    }

    addComment(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "ReviewTaskService.addComment")
        );
    }

    deleteComment(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "ReviewTaskService.deleteComment"
            )
        );
    }

    getHtmlFromSchema(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "ReviewTaskService.getHtmlFromSchema"
            )
        );
    }

    cascadeUpdateDataHash(..._args: any[]): Promise<number> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "ReviewTaskService.cascadeUpdateDataHash"
            )
        );
    }
}
