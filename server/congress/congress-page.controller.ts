import {
    Controller,
    Get,
    Header,
    NotFoundException,
    Req,
    Res,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { parse } from "url";
import { Public } from "../auth/decorators/auth.decorator";
import { CaptchaService } from "../captcha/captcha.service";
import { FeatureFlagService } from "../feature-flag/feature-flag.service";
import type { BaseRequest } from "../types";
import { ViewService } from "../view/view.service";

@Controller(":namespace?")
export class CongressPageController {
    constructor(
        private readonly viewService: ViewService,
        private readonly configService: ConfigService,
        private readonly captchaService: CaptchaService,
        private readonly featureFlags: FeatureFlagService
    ) {}

    @Public()
    @ApiTags("pages")
    @Get("congresso")
    @Header("Cache-Control", "max-age=60, must-revalidate")
    public async congressPage(@Req() req: BaseRequest, @Res() res: Response) {
        if (!this.featureFlags.isEnableCongressPages()) {
            throw new NotFoundException();
        }
        const queryObject = Object.assign(parse(req.url, true).query, {
            nameSpace: req.params.namespace,
            sitekey: this.configService.get<string>("recaptcha_sitekey"),
            captcha: this.captchaService.getClientConfig(),
        });
        await this.viewService.render(req, res, "/congress-page", queryObject);
    }
}
