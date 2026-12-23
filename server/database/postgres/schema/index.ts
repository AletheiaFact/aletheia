// Re-exports module Drizzle schemas for the global Drizzle client.
// Add new modules here as they are ported (one re-export line per module).

export * from "../../../personality/postgres/schema/personality.schema";
export * from "../../../source/postgres/schema/source.schema";
export * from "../../../topic/postgres/schema/topic.schema";
export * from "../../../badge/postgres/schema/badge.schema";
export * from "../../../group/postgres/schema/group.schema";
export * from "../../../verification-request/postgres/schema/verification-request.schema";
export * from "../../../claim/postgres/schema/claim.schema";
export * from "../../../claim/claim-revision/postgres/schema/claim-revision.schema";
export * from "../../../claim/types/sentence/postgres/schema/sentence.schema";
export * from "../../../claim/types/paragraph/postgres/schema/paragraph.schema";
export * from "../../../claim/types/speech/postgres/schema/speech.schema";
export * from "../../../claim/types/unattributed/postgres/schema/unattributed.schema";
export * from "../../../claim/types/image/postgres/schema/image.schema";
export * from "../../../report/postgres/schema/report.schema";
export * from "../../../users/postgres/schema/user.schema";
export * from "../../../auth/name-space/postgres/schema/name-space.schema";
export * from "../../../state-event/postgres/schema/state-event.schema";
export * from "../../../history/postgres/schema/history.schema";
export * from "../../../chat-bot-state/postgres/schema/chat-bot-state.schema";
export * from "../../../wikidata/postgres/schema/wikidata-cache.schema";
export * from "../../../ai-task/postgres/schema/ai-task.schema";
export * from "../../../copilot/postgres/schema/copilot-session.schema";
export * from "../../../editor/postgres/schema/editor.schema";
export * from "../../../daily-report/postgres/schema/daily-report.schema";
export * from "../../../claim-review/postgres/schema/claim-review.schema";
export * from "../../../review-task/postgres/schema/review-task.schema";
export * from "../../../review-task/comment/postgres/schema/comment.schema";
export * from "../../../organization/postgres/schema/organization.schema";
export * from "../../../events/postgres/schema/event.schema";
export * from "../../../claim/types/debate/postgres/schema/debate.schema";
