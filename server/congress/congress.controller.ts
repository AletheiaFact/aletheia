import {
    Controller,
    Get,
    Header,
    Inject,
    NotFoundException,
    Post,
    Put,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { objectId } from "../../lib/schemas";
import { AdminOnly, Public } from "../auth/decorators/auth.decorator";
import { ZodBody, ZodParam, ZodQuery } from "../common/validation";
import { FeatureFlagService } from "../feature-flag/feature-flag.service";
import type {
    ICongressReadService,
    ICongressService,
    SpeechUpsertStatus,
} from "../interfaces/congress.service.interface";
import { CongressFilingService } from "./congress-filing.service";
import { CongressMembersService } from "./congress-members.service";
import {
    CongressStatsQueryDto,
    CongressStatsQuerySchema,
    FileDraftDto,
    FileDraftSchema,
    ListMembersQueryDto,
    ListMembersQuerySchema,
    MemberChecksQueryDto,
    MemberChecksQuerySchema,
    UpsertMembersDto,
    UpsertMembersSchema,
    UpsertSpeechesDto,
    UpsertSpeechesSchema,
} from "./dto/congress.dto";
import type { House } from "./pipeline/types";
import { rangeBound } from "./shared/congress.rules";

@ApiTags("congress")
@Controller("api/congress")
export class CongressController {
    constructor(
        @Inject("CongressService")
        private readonly congress: ICongressService,
        @Inject("CongressReadService")
        private readonly reads: ICongressReadService,
        private readonly members: CongressMembersService,
        private readonly filing: CongressFilingService,
        private readonly featureFlags: FeatureFlagService
    ) {}

    @AdminOnly({ allowM2M: true })
    @ApiOperation({
        summary: "Store members and link them to personalities by Wikidata id",
    })
    @Put("members")
    async upsertMembers(@ZodBody(UpsertMembersSchema) body: UpsertMembersDto) {
        return { results: await this.members.upsertAll(body.members) };
    }

    @AdminOnly({ allowM2M: true })
    @ApiOperation({ summary: "Store processed speeches; safe to repeat" })
    @Post("speeches")
    async upsertSpeeches(
        @ZodBody(UpsertSpeechesSchema) body: UpsertSpeechesDto
    ) {
        const results: {
            house: House;
            externalId: string;
            status: SpeechUpsertStatus;
        }[] = [];
        for (const speech of body.speeches) {
            results.push({
                house: speech.house,
                externalId: speech.externalId,
                status: await this.congress.upsertSpeech(speech),
            });
        }
        return { results };
    }

    @AdminOnly({ allowM2M: true })
    @ApiOperation({
        summary: "Put one drafted check in the review queue; safe to repeat",
    })
    @Post("drafts")
    fileDraft(@ZodBody(FileDraftSchema) body: FileDraftDto) {
        return this.filing.file(body);
    }

    @Public()
    @ApiOperation({ summary: "Coverage and party balance of the pipeline" })
    @Get("stats")
    @Header("Cache-Control", "public, max-age=300")
    getStats(
        @ZodQuery(CongressStatsQuerySchema) { from, to }: CongressStatsQueryDto
    ) {
        this.assertEnabled();
        return this.reads.getStats({
            from: from ? rangeBound(from, "from") : undefined,
            to: to ? rangeBound(to, "to") : undefined,
        });
    }

    @Public()
    @ApiOperation({ summary: "Members of Congress" })
    @Get("members")
    @Header("Cache-Control", "public, max-age=60")
    listMembers(@ZodQuery(ListMembersQuerySchema) query: ListMembersQueryDto) {
        this.assertEnabled();
        return this.reads.listMembers(query);
    }

    @Public()
    @ApiOperation({ summary: "A member and their published checks" })
    @Get("members/by-personality/:id")
    @Header("Cache-Control", "public, max-age=60")
    getByPersonality(
        @ZodParam("id", objectId) id: string,
        @ZodQuery(MemberChecksQuerySchema)
        { page, pageSize }: MemberChecksQueryDto
    ) {
        this.assertEnabled();
        return this.reads.getByPersonality(id, page, pageSize);
    }

    private assertEnabled() {
        if (!this.featureFlags.isEnableCongressPages()) {
            throw new NotFoundException("Endpoint disabled");
        }
    }
}
