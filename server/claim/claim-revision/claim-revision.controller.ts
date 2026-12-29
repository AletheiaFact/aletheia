import {
    Controller,
    Get,
    Inject,
    NotFoundException,
    Req,
    Res,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Public } from "../../auth/decorators/auth.decorator";
import type { Response } from "express";
import type { BaseRequest } from "../../types";
import { administersAnyNameSpace } from "../../auth/viewer";
import { withVisiblePersonalities } from "../../personality/visible-personalities";
import { varyBySession } from "../../common/response-cache";
import type { IClaimService } from "../../interfaces/claim.service.interface";
import { withoutTranscriptTurns } from "../shared/claim.rules";
import type { IClaimRevisionService } from "../../interfaces/claim-revision.service.interface";
import { ZodParam } from "../../common/validation";
import { entityId } from "../../../lib/schemas";

@Controller()
export class ClaimRevisionController {
    constructor(
        @Inject("ClaimRevisionService")
        private claimRevisionService: IClaimRevisionService,
        @Inject("ClaimService")
        private claimService: IClaimService
    ) {}

    @Public()
    @ApiTags("claim-revision")
    @Get("api/claim-revision/:id")
    async getById(
        @ZodParam("id", entityId) id: string,
        @Req() req: BaseRequest,
        @Res({ passthrough: true }) res: Response
    ) {
        varyBySession(req, res);
        const revision: any = await this.claimRevisionService.getRevisionById(
            id
        );
        if (!revision) return revision;

        // A revision is as visible as the claim it belongs to
        if (
            !administersAnyNameSpace(req) &&
            !(await this.claimService.count({
                _id: String(revision.claimId),
                isHidden: false,
                isDeleted: false,
            }))
        ) {
            throw new NotFoundException();
        }
        return {
            ...withVisiblePersonalities(revision, req),
            content: Array.isArray(revision.content)
                ? revision.content.map(withoutTranscriptTurns)
                : revision.content,
        };
    }
}
