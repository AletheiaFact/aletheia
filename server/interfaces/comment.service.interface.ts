import type { EntityRef } from "./entity-ref.type";
import type { UpdateCommentDTO } from "../review-task/comment/dto/create-comment.dto";

/** Backend-neutral surface of the comment service (foundation doc §4.1). */
export type ICommentService = {
    create(comment: any): Promise<any>;
    updateManyComments(comments: any[]): Promise<any>;
    update(id: string, UpdateCommentDto: UpdateCommentDTO): Promise<any>;
    createReplyComment(id: string, commentBody: any): Promise<any>;
    deleteReplyComment(id: string, replyId: string): Promise<any>;
    cascadeUpdateSentenceTarget(
        oldSentenceId: EntityRef,
        newSentenceId: EntityRef,
        session: unknown
    ): Promise<number>;
};
