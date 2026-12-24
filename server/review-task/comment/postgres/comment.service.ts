import { Injectable } from "@nestjs/common";
import type { ICommentService } from "../../../interfaces/comment.service.interface";
import { NotImplementedError } from "../../../database/errors";

// Not ported yet: every method fails loudly with a 501 (foundation doc §1.5)
// so the application can boot on Postgres while the ports land.
@Injectable()
export class PostgresCommentService implements ICommentService {
    create(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "CommentService.create")
        );
    }

    updateManyComments(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "CommentService.updateManyComments"
            )
        );
    }

    update(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "CommentService.update")
        );
    }

    createReplyComment(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "CommentService.createReplyComment"
            )
        );
    }

    deleteReplyComment(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "CommentService.deleteReplyComment"
            )
        );
    }

    cascadeUpdateSentenceTarget(..._args: any[]): Promise<number> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "CommentService.cascadeUpdateSentenceTarget"
            )
        );
    }
}
