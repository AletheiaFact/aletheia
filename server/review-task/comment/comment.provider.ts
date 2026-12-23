import { Provider } from "@nestjs/common";
import type { ICommentService } from "../../interfaces/comment.service.interface";
import { MongoCommentService } from "./mongo/comment.service";
import { PostgresCommentService } from "./postgres/comment.service";
import { createDbServiceProvider } from "../../database/db-service.provider";

export const commentServiceProvider: Provider =
    createDbServiceProvider<ICommentService>(
        "CommentService",
        MongoCommentService,
        PostgresCommentService
    );
