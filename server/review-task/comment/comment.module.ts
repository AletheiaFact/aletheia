import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { ConfigModule } from "@nestjs/config";
import { Comment, CommentSchema } from "./mongo/schemas/comment.schema";
import { CommentController } from "./comment.controller";
import { UsersModule } from "../../users/users.module";
import { AbilityModule } from "../../auth/ability/ability.module";
import { commentServiceProvider } from "./comment.provider";
import { MongoCommentService } from "./mongo/comment.service";
import { PostgresCommentService } from "./postgres/comment.service";
import dbConfig from "../../config/db.config";

export const CommentModel = MongooseModule.forFeature([
    {
        name: Comment.name,
        schema: CommentSchema,
    },
]);

@Module({
    imports: [
        ...(dbConfig.type === "mongodb" ? [CommentModel] : []),
        UsersModule,
        ConfigModule,
        AbilityModule,
    ],
    providers: [
        commentServiceProvider,
        dbConfig.type === "postgres"
            ? PostgresCommentService
            : MongoCommentService,
    ],
    exports: ["CommentService"],
    controllers: [CommentController],
})
export class CommentModule {}
