import { Controller, Param, Put, Body, Get, Req, Res } from "@nestjs/common";
import { ImageService } from "./image.service";
import type { Response } from "express";
import type { BaseRequest } from "../../../types";
import { ClaimReviewService } from "../../../claim-review/claim-review.service";
import { toVisibleContent } from "../../../claim-review/shared/review-visibility";
import { varyBySession } from "../../../common/response-cache";
import { ApiTags } from "@nestjs/swagger";
import { Public } from "../../../auth/decorators/auth.decorator";

@Controller()
export class ImageController {
    constructor(
        private imageService: ImageService,
        private claimReviewService: ClaimReviewService
    ) {}

    @Public()
    @ApiTags("claim")
    @Get("api/image/:data_hash")
    async getSentenceByHash(
        @Param("data_hash") data_hash: string,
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
    update(@Param("data_hash") data_hash: string, @Body() topics: any[]) {
        return this.imageService.updateImageWithTopics(topics, data_hash);
    }
}
