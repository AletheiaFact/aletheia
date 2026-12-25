CREATE TABLE IF NOT EXISTS "app_user" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legacy_object_id" text,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"ory_id" text NOT NULL,
	"first_password_changed" boolean DEFAULT false NOT NULL,
	"role" jsonb DEFAULT '{"main":"regular"}'::jsonb NOT NULL,
	"totp" boolean DEFAULT false NOT NULL,
	"badge_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"state" text DEFAULT 'active' NOT NULL,
	"is_deleted" boolean DEFAULT false NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "name_space" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legacy_object_id" text,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"user_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"is_deleted" boolean DEFAULT false NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "state_event" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legacy_object_id" text,
	"claim_id" uuid NOT NULL,
	"type" text NOT NULL,
	"task_id" uuid,
	"draft" boolean NOT NULL,
	"date" timestamp with time zone NOT NULL,
	"is_deleted" boolean DEFAULT false NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legacy_object_id" text,
	"target_id" uuid NOT NULL,
	"target_model" text NOT NULL,
	"user_id" uuid,
	"performed_by" jsonb,
	"type" text NOT NULL,
	"details" jsonb NOT NULL,
	"date" timestamp with time zone NOT NULL,
	"is_deleted" boolean DEFAULT false NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "chat_bot_state" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legacy_object_id" text,
	"data_hash" text NOT NULL,
	"machine" jsonb NOT NULL,
	"is_deleted" boolean DEFAULT false NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "wikidata_cache" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legacy_object_id" text,
	"wikidata_id" text NOT NULL,
	"language" text NOT NULL,
	"props" jsonb NOT NULL,
	"is_deleted" boolean DEFAULT false NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ai_task" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legacy_object_id" text,
	"type" text NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"content" jsonb NOT NULL,
	"callback_route" text NOT NULL,
	"callback_params" jsonb NOT NULL,
	"is_deleted" boolean DEFAULT false NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "copilot_session" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legacy_object_id" text,
	"user_id" uuid NOT NULL,
	"claim_review_data_hash" text NOT NULL,
	"messages" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"context" jsonb,
	"is_active" boolean DEFAULT true NOT NULL,
	"is_deleted" boolean DEFAULT false NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "editor" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legacy_object_id" text,
	"editor_content_object" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"reference_id" uuid NOT NULL,
	"is_deleted" boolean DEFAULT false NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "daily_report" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legacy_object_id" text,
	"report_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"date" timestamp with time zone NOT NULL,
	"name_space" text NOT NULL,
	"is_deleted" boolean DEFAULT false NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "claim_review" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legacy_object_id" text,
	"personality_id" uuid,
	"target_id" uuid,
	"target_model" text NOT NULL,
	"users_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"data_hash" text NOT NULL,
	"report_id" uuid NOT NULL,
	"report_model" text NOT NULL,
	"date" timestamp with time zone NOT NULL,
	"is_published" boolean NOT NULL,
	"is_hidden" boolean DEFAULT false NOT NULL,
	"is_partial_review" boolean DEFAULT false NOT NULL,
	"name_space" text DEFAULT 'main' NOT NULL,
	"is_deleted" boolean DEFAULT false NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "review_task" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legacy_object_id" text,
	"machine" jsonb NOT NULL,
	"data_hash" text NOT NULL,
	"report_model" text NOT NULL,
	"classification_methodology" text,
	"name_space" text DEFAULT 'main' NOT NULL,
	"target_id" uuid NOT NULL,
	"review_task_type" text NOT NULL,
	"state_history" jsonb,
	"stage_durations" jsonb,
	"is_deleted" boolean DEFAULT false NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "comment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legacy_object_id" text,
	"from" integer,
	"to" integer,
	"comment" text NOT NULL,
	"text" text NOT NULL,
	"user_id" uuid NOT NULL,
	"target_id" uuid NOT NULL,
	"resolved" boolean DEFAULT false NOT NULL,
	"reply_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"is_reply" boolean DEFAULT false NOT NULL,
	"type" text DEFAULT 'review' NOT NULL,
	"is_deleted" boolean DEFAULT false NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "organization" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legacy_object_id" text,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"logo_id" uuid NOT NULL,
	"website" text,
	"is_deleted" boolean DEFAULT false NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "event" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legacy_object_id" text,
	"data_hash" text NOT NULL,
	"badge" text NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"description" text NOT NULL,
	"location" text NOT NULL,
	"start_date" timestamp with time zone DEFAULT now() NOT NULL,
	"end_date" timestamp with time zone DEFAULT now() NOT NULL,
	"main_topic_id" uuid NOT NULL,
	"filter_topic_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"is_deleted" boolean DEFAULT false NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "event_participant" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	"order" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "debate" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legacy_object_id" text,
	"type" text DEFAULT 'debate' NOT NULL,
	"data_hash" text NOT NULL,
	"content_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"is_live" boolean DEFAULT false NOT NULL,
	"claim_revision_id" uuid NOT NULL,
	"is_deleted" boolean DEFAULT false NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "debate_transcript_turn" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"legacy_object_id" text,
	"debate_id" uuid NOT NULL,
	"position" bigserial NOT NULL,
	"speech_id" uuid NOT NULL,
	"personality_id" uuid NOT NULL,
	"text" text NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"external_id" text,
	"started_at" timestamp with time zone,
	"checkability" double precision,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "app_user_legacy_object_id_uq" ON "app_user" USING btree ("legacy_object_id") WHERE "app_user"."legacy_object_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "app_user_email_uq" ON "app_user" USING btree ("email") WHERE "app_user"."is_deleted" = false;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "app_user_ory_id_uq" ON "app_user" USING btree ("ory_id") WHERE "app_user"."is_deleted" = false;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_user_badge_ids_idx" ON "app_user" USING gin ("badge_ids");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "app_user_name_trgm_idx" ON "app_user" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "name_space_legacy_object_id_uq" ON "name_space" USING btree ("legacy_object_id") WHERE "name_space"."legacy_object_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "name_space_slug_idx" ON "name_space" USING btree ("slug");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "name_space_user_ids_idx" ON "name_space" USING gin ("user_ids");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "state_event_legacy_object_id_uq" ON "state_event" USING btree ("legacy_object_id") WHERE "state_event"."legacy_object_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "state_event_claim_id_idx" ON "state_event" USING btree ("claim_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "state_event_task_id_idx" ON "state_event" USING btree ("task_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "history_legacy_object_id_uq" ON "history" USING btree ("legacy_object_id") WHERE "history"."legacy_object_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "history_target_idx" ON "history" USING btree ("target_model","target_id","date");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "history_user_id_idx" ON "history" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "chat_bot_state_legacy_object_id_uq" ON "chat_bot_state" USING btree ("legacy_object_id") WHERE "chat_bot_state"."legacy_object_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "chat_bot_state_data_hash_uq" ON "chat_bot_state" USING btree ("data_hash");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "wikidata_cache_legacy_object_id_uq" ON "wikidata_cache" USING btree ("legacy_object_id") WHERE "wikidata_cache"."legacy_object_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "wikidata_cache_wikidata_id_language_uq" ON "wikidata_cache" USING btree ("wikidata_id","language");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "wikidata_cache_created_at_idx" ON "wikidata_cache" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "ai_task_legacy_object_id_uq" ON "ai_task" USING btree ("legacy_object_id") WHERE "ai_task"."legacy_object_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_task_state_created_at_idx" ON "ai_task" USING btree ("state","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "copilot_session_legacy_object_id_uq" ON "copilot_session" USING btree ("legacy_object_id") WHERE "copilot_session"."legacy_object_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "copilot_session_user_hash_idx" ON "copilot_session" USING btree ("user_id","claim_review_data_hash","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "editor_legacy_object_id_uq" ON "editor" USING btree ("legacy_object_id") WHERE "editor"."legacy_object_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "editor_reference_id_idx" ON "editor" USING btree ("reference_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "daily_report_legacy_object_id_uq" ON "daily_report" USING btree ("legacy_object_id") WHERE "daily_report"."legacy_object_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "daily_report_name_space_date_idx" ON "daily_report" USING btree ("name_space","date");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "claim_review_legacy_object_id_uq" ON "claim_review" USING btree ("legacy_object_id") WHERE "claim_review"."legacy_object_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "claim_review_data_hash_idx" ON "claim_review" USING btree ("data_hash");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "claim_review_listing_idx" ON "claim_review" USING btree ("name_space","is_deleted","is_hidden","is_published","date");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "claim_review_target_id_idx" ON "claim_review" USING btree ("target_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "claim_review_personality_id_idx" ON "claim_review" USING btree ("personality_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "claim_review_report_id_idx" ON "claim_review" USING btree ("report_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "claim_review_users_ids_idx" ON "claim_review" USING gin ("users_ids");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "review_task_legacy_object_id_uq" ON "review_task" USING btree ("legacy_object_id") WHERE "review_task"."legacy_object_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "review_task_data_hash_uq" ON "review_task" USING btree ("data_hash");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "review_task_listing_idx" ON "review_task" USING btree ("name_space","review_task_type","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "review_task_target_id_idx" ON "review_task" USING btree ("target_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "review_task_machine_value_idx" ON "review_task" USING gin (("machine" -> 'value') jsonb_path_ops);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "review_task_review_data_idx" ON "review_task" USING gin (("machine" #> '{context,reviewData}') jsonb_path_ops);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "comment_legacy_object_id_uq" ON "comment" USING btree ("legacy_object_id") WHERE "comment"."legacy_object_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "comment_target_id_idx" ON "comment" USING btree ("target_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "comment_user_id_idx" ON "comment" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "comment_reply_ids_idx" ON "comment" USING gin ("reply_ids");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "organization_legacy_object_id_uq" ON "organization" USING btree ("legacy_object_id") WHERE "organization"."legacy_object_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "organization_slug_uq" ON "organization" USING btree ("slug") WHERE "organization"."is_deleted" = false;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "organization_logo_id_idx" ON "organization" USING btree ("logo_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "organization_name_trgm_idx" ON "organization" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "event_legacy_object_id_uq" ON "event" USING btree ("legacy_object_id") WHERE "event"."legacy_object_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "event_data_hash_uq" ON "event" USING btree ("data_hash");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "event_slug_uq" ON "event" USING btree ("slug");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "event_end_date_idx" ON "event" USING btree ("end_date");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "event_main_topic_id_idx" ON "event" USING btree ("main_topic_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "event_filter_topic_ids_idx" ON "event" USING gin ("filter_topic_ids");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "event_participant_event_id_idx" ON "event_participant" USING btree ("event_id","order");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "event_participant_organization_id_idx" ON "event_participant" USING btree ("organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "debate_legacy_object_id_uq" ON "debate" USING btree ("legacy_object_id") WHERE "debate"."legacy_object_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "debate_claim_revision_id_idx" ON "debate" USING btree ("claim_revision_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "debate_content_ids_idx" ON "debate" USING gin ("content_ids");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "debate_is_live_idx" ON "debate" USING btree ("is_live","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "debate_transcript_turn_legacy_object_id_uq" ON "debate_transcript_turn" USING btree ("legacy_object_id") WHERE "debate_transcript_turn"."legacy_object_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "debate_transcript_turn_debate_id_idx" ON "debate_transcript_turn" USING btree ("debate_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "debate_transcript_turn_external_id_uq" ON "debate_transcript_turn" USING btree ("debate_id","external_id") WHERE "debate_transcript_turn"."external_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "debate_transcript_turn_speech_id_idx" ON "debate_transcript_turn" USING btree ("speech_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "debate_transcript_turn_personality_id_idx" ON "debate_transcript_turn" USING btree ("personality_id");