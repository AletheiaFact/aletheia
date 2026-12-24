import { Injectable } from "@nestjs/common";
import type { IReviewTaskQueueService } from "../../interfaces/review-task-queue.service.interface";
import { NotImplementedError } from "../../database/errors";

// Not ported yet: every method fails loudly with a 501 (foundation doc §1.5)
// so the application can boot on Postgres while the ports land.
@Injectable()
export class PostgresReviewTaskQueueService implements IReviewTaskQueueService {
    transitionAtomically(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "ReviewTaskQueueService.transitionAtomically"
            )
        );
    }

    updateAtomically(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "ReviewTaskQueueService.updateAtomically"
            )
        );
    }

    enqueueUnassigned(..._args: any[]): Promise<boolean> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "ReviewTaskQueueService.enqueueUnassigned"
            )
        );
    }

    createAssigned(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "ReviewTaskQueueService.createAssigned"
            )
        );
    }

    findOldest(..._args: any[]): Promise<any[]> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "ReviewTaskQueueService.findOldest"
            )
        );
    }

    countMatching(..._args: any[]): Promise<number> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "ReviewTaskQueueService.countMatching"
            )
        );
    }

    publishSubmitted(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "ReviewTaskQueueService.publishSubmitted"
            )
        );
    }
}
