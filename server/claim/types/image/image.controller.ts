import { Controller, Put, Get, Inject, Req, Res } from "@nestjs/common";
import type { IImageService } from "../../../interfaces/image.service.interface";
import type { Response } from "express";
import type { BaseRequest } from "../../../types";
import { ClaimReviewService } from "../../../claim-review/claim-review.service";
import { toVisibleContent } from "../../../claim-review/shared/review-visibility";
import { varyBySession } from "../../../common/response-cache";
import { ApiTags } from "@nestjs/swagger";
import { Public } from "../../../auth/decorators/auth.decorator";
import { ZodBody, ZodParam } from "../../../common/validation";
import { dataHash } from "../../../../lib/schemas";
import { ContentTopicsSchema } from "../../dto/claim.dto";
import type { ContentTopicsDto } from "../../dto/claim.dto";

@Controller()
export class ImageController {
    constructor(
        @Inject("ImageService") private imageService: IImageService,
        private claimReviewService: ClaimReviewService
    ) {}

    @Public()
    @ApiTags("claim")
    @Get("api/image/:data_hash")
    async getSentenceByHash(
        @ZodParam("data_hash", dataHash) data_hash: string,
        @Req() req: BaseRequest,
        @Res({ passthrough: true }) res: Response
    ) {
        varyBySession(req, res);
        return toVisibleContent(
            await this.imageService.getByDataHash(data_hash),
            req,
            () => this.claimReviewService.getReviewByDataHash(data_hash)
        );
    }

    @ApiTags("claim")
    @Put("api/image/:data_hash")
    update(
        @ZodParam("data_hash", dataHash) data_hash: string,
        @ZodBody(ContentTopicsSchema) topics: ContentTopicsDto
    ) {
        return this.imageService.updateImageWithTopics(topics, data_hash);
    }
}
