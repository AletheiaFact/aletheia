import { z } from "zod";
import {
    isoDateTime,
    nonEmptyText,
    pageQuery,
    pageSizeQuery,
    wikidataId,
} from "../../../lib/schemas";
import {
    ClassificationEnum,
    ClassificationKey,
} from "../../../lib/classification";
import {
    DraftRecord,
    HOUSES,
    MemberRecord,
    SpeechRecord,
} from "../pipeline/types";

// Links end up in an HTML attribute, so characters that could close it are
// refused; a valid URL has them percent-encoded.
const webUrl = z
    .url({ protocol: /^https?$/ })
    .max(2000)
    .regex(/^[^\s"'<>`{}|\\]+$/, { error: "Invalid URL characters" });

const house = z.enum(HOUSES);
const externalId = z
    .string()
    .regex(/^[\w.:-]{1,120}$/, { error: "Invalid external id" });
const party = nonEmptyText(60);
const state = nonEmptyText(30);

export const MAX_MEMBERS_PER_REQUEST = 100;
export const MAX_SPEECHES_PER_REQUEST = 50;
const MAX_SENTENCES = 5000;

const MemberSchema: z.ZodType<MemberRecord> = z.strictObject({
    house,
    externalId,
    name: nonEmptyText(200),
    fullName: nonEmptyText(300).optional(),
    party,
    state,
    inOffice: z.boolean(),
    wikidataId: wikidataId.optional(),
    wikidataMatch: z
        .enum(["house-id", "name-and-birth", "manual"])
        .optional()
        .meta({
            description:
                "Only house-id and manual link the member to a personality",
        }),
    profileUrl: webUrl.optional(),
});

export const UpsertMembersSchema = z.strictObject({
    members: z.array(MemberSchema).min(1).max(MAX_MEMBERS_PER_REQUEST),
});
export type UpsertMembersDto = z.output<typeof UpsertMembersSchema>;

const SpeechSchema: z.ZodType<SpeechRecord> = z
    .strictObject({
        house,
        externalId,
        memberExternalId: externalId,
        memberName: nonEmptyText(200),
        party,
        state,
        startedAt: isoDateTime,
        publishedAt: isoDateTime.optional(),
        sessionType: nonEmptyText(200).optional(),
        sourceUrl: webUrl,
        paragraphs: z
            .array(z.array(nonEmptyText(10_000)).min(1).max(1000))
            .min(1)
            .max(2000),
        sentences: z
            .array(
                z.strictObject({
                    index: z.int().min(0),
                    text: nonEmptyText(10_000),
                    score: z.number().min(0).max(1),
                    checkable: z.boolean(),
                })
            )
            .max(MAX_SENTENCES),
        pipelineVersion: nonEmptyText(100),
    })
    .superRefine((speech, ctx) => {
        const flat = speech.paragraphs.flat();
        if (flat.length > MAX_SENTENCES) {
            ctx.addIssue({
                code: "custom",
                path: ["paragraphs"],
                message: `More than ${MAX_SENTENCES} sentences`,
            });
        }
        const seen = new Set<number>();
        speech.sentences.forEach(({ index, text }, position) => {
            if (seen.has(index) || flat[index] !== text) {
                ctx.addIssue({
                    code: "custom",
                    path: ["sentences", position],
                    message: seen.has(index)
                        ? "Repeated sentence index"
                        : "Text is not the paragraphs' sentence at this index",
                });
            }
            seen.add(index);
        });
    });

export const UpsertSpeechesSchema = z.strictObject({
    speeches: z.array(SpeechSchema).min(1).max(MAX_SPEECHES_PER_REQUEST),
});
export type UpsertSpeechesDto = z.output<typeof UpsertSpeechesSchema>;

// The numeric members of the enum also reverse-map to names.
const classification = z.enum(
    Object.keys(ClassificationEnum).filter((key) => isNaN(Number(key))) as [
        ClassificationKey,
        ...ClassificationKey[]
    ]
);

const draftText = z.string().trim().max(20_000).optional();

export const FileDraftSchema: z.ZodType<DraftRecord> = z.strictObject({
    house,
    speechExternalId: externalId,
    sentenceIndex: z.int().min(0),
    questions: z.array(nonEmptyText(1000)).max(20),
    report: draftText,
    verification: draftText,
    summary: draftText,
    classification: classification.optional().meta({
        description: "Suggested label; a person must confirm it",
    }),
    sources: z
        .array(
            z.strictObject({
                href: webUrl,
                title: nonEmptyText(500).optional(),
                field: z.enum(["summary", "report", "verification"]).optional(),
                quotedText: nonEmptyText(5000).optional(),
            })
        )
        .max(50),
    draftedBy: nonEmptyText(200),
});
export type FileDraftDto = z.output<typeof FileDraftSchema>;

export const ListMembersQuerySchema = z.object({
    page: pageQuery.default(0),
    pageSize: pageSizeQuery(100).default(24),
    house: house.optional(),
    party: party.optional(),
    state: state.optional(),
    q: z.string().trim().max(100).optional(),
    inOffice: z
        .enum(["true", "false", "all"])
        .default("true")
        .transform((value) => (value === "all" ? undefined : value === "true"))
        .meta({ description: "true (default), false or all" }),
});
export type ListMembersQueryDto = z.output<typeof ListMembersQuerySchema>;

export const MemberChecksQuerySchema = z.object({
    page: pageQuery.default(0),
    pageSize: pageSizeQuery(50).default(10),
});
export type MemberChecksQueryDto = z.output<typeof MemberChecksQuerySchema>;

const day = z.union([z.iso.date(), isoDateTime]).optional();
export const CongressStatsQuerySchema = z.object({
    from: day.meta({ description: "First day of the speeches (Brasília)" }),
    to: day.meta({ description: "Last day of the speeches, included" }),
});
export type CongressStatsQueryDto = z.output<typeof CongressStatsQuerySchema>;
