import type { ICommentService } from "../../interfaces/comment.service.interface";
import type { MongoCommentService } from "./mongo/comment.service";
import type { PostgresCommentService } from "./postgres/comment.service";
import type { ExactlyImplements } from "../../interfaces/service-surface.type";

// Compile-time surface gate, enforced by yarn build-ts (see
// server/interfaces/service-surface.type.ts for the semantics).
export const _mongoExact: ExactlyImplements<
    MongoCommentService,
    ICommentService
> = true;
export const _pgExact: ExactlyImplements<
    PostgresCommentService,
    ICommentService
> = true;
