import { z } from "zod";
import { objectId } from "../../../../lib/schemas";
import { CommentEnum } from "../schema/comment.schema";

export const UpdateCommentFieldsSchema = z.object({
    comment: z.string().optional(),
    text: z.string().optional(),
    from: z.number().nullish(),
    to: z.number().nullish(),
    resolved: z.boolean().optional(),
    type: z.enum(CommentEnum).optional(),
    user: z.union([objectId, z.object({ _id: objectId })]).nullish(),
});

export const UpdateCommentSchema = z.strictObject(
    UpdateCommentFieldsSchema.omit({ from: true, to: true }).shape
);

export type UpdateCommentBody = z.output<typeof UpdateCommentSchema>;
