import {
    Controller,
    Get,
    Inject,
    NotFoundException,
    Post,
    Put,
    Req,
    Res,
} from "@nestjs/common";
import type { Request, Response } from "express";
import type { IImageService } from "../interfaces/image.service.interface";
import { parse } from "url";

import { ViewService } from "../view/view.service";
import type { IBadgeService } from "../interfaces/badge.service.interface";
import {
    CreateBadgeDto,
    CreateBadgeSchema,
    UpdateBadgeDto,
    UpdateBadgeSchema,
} from "./dto/badge.dto";
import { ZodBody } from "../common/validation";
import type { Badge } from "./mongo/schemas/badge.schema";
import { Types } from "mongoose";
import { ApiTags } from "@nestjs/swagger";
import { UtilService } from "../util";
import { AdminOnly } from "../auth/decorators/auth.decorator";
import { ConfigService } from "@nestjs/config";
import { CaptchaService } from "../captcha/captcha.service";
import type { IUsersService } from "../interfaces/users.service.interface";

@Controller(":namespace?")
export class BadgeController {
    constructor(
        @Inject("BadgeService") private badgeService: IBadgeService,
        private viewService: ViewService,
        @Inject("ImageService")
        private imageService: IImageService,
        @Inject("UsersService") private usersService: IUsersService,
        private util: UtilService,
        private configService: ConfigService,
        private captchaService: CaptchaService
    ) {}

    @AdminOnly()
    @ApiTags("badge")
    @Post("api/badge")
    public async createBadge(
        @ZodBody(CreateBadgeSchema) badge: CreateBadgeDto,
        @Req() request: any
    ) {
        const { users, ...rest } = badge;
        const image = rest.image._id
            ? rest.image
            : await this.imageService.create(rest.image);

        const createdBadge = await this.badgeService.create({ ...rest, image });
        createdBadge.image = image;

        if (users) {
            users.forEach((user) => {
                const isAuthorized = this.util.canEditUser(user, request);
                if (isAuthorized) {
                    {
                        this.usersService.updateUser(user._id, {
                            badges: [...user.badges, createdBadge._id],
                        });
                    }
                }
            });
        }

        return createdBadge;
    }

    @AdminOnly()
    @ApiTags("badge")
    @Put("api/badge/:id")
    public async updateBadge(
        @ZodBody(UpdateBadgeSchema) badge: UpdateBadgeDto,
        @Req() request: any
    ) {
        const { users, ...rest } = badge;
        const image = rest.image._id
            ? rest.image
            : await this.imageService.create(rest.image);

        const updatedBadge = await this.badgeService.update({ ...rest, image });
        if (!updatedBadge) {
            throw new NotFoundException("Badge not found");
        }
        updatedBadge.image = image;

        const usersWithBadge = await this.usersService.findAll({
            badges: new Types.ObjectId(updatedBadge._id),
        });

        // Remove badge from users that no longer have it
        usersWithBadge.forEach((user) => {
            const isAuthorized = this.util.canEditUser(user, request);

            if (!isAuthorized) {
                return;
            }
            const userId = user._id.toString();
            const usersIds = users.map((user) => user._id);
            const isUserIdOnUsersList = usersIds.includes(userId);

            if (!isUserIdOnUsersList) {
                this.usersService.updateUser(user._id, {
                    badges: user.badges.filter(
                        (userBadge: any) =>
                            userBadge._id.toString() !==
                            updatedBadge._id.toString()
                    ) as Badge[],
                });
                user.badges = user.badges.filter(
                    (userBadge: any) =>
                        userBadge._id.toString() !== updatedBadge._id.toString()
                );
            }
        });

        // Add badge to users that should now have it
        users.forEach((user) => {
            const isAuthorized = this.util.canEditUser(user, request);

            if (isAuthorized) {
                if (
                    !user.badges?.some(
                        (userBadge: any) =>
                            userBadge._id !==
                            new Types.ObjectId(updatedBadge._id)
                    )
                ) {
                    this.usersService.updateUser(user._id, {
                        badges: [...user.badges, updatedBadge._id],
                    });
                }
            }

            return updatedBadge;
        });
    }

    @ApiTags("badge")
    @Get("api/badge")
    public async listBadges() {
        return this.badgeService.listAll();
    }

    @AdminOnly()
    @ApiTags("admin")
    @Get("admin/badges")
    public async adminBadges(@Req() req: Request, @Res() res: Response) {
        const badges = await this.badgeService.listAll();
        const users = await this.usersService.findAll({
            project: {
                _id: 1,
                name: 1,
                role: 1,
                badges: 1,
            },
        });
        const parsedUrl = parse(req.url, true);

        const query = Object.assign(parsedUrl.query, {
            badges,
            users,
            nameSpace: req.params.namespace,
            sitekey: this.configService.get<string>("recaptcha_sitekey"),
            captcha: this.captchaService.getClientConfig(),
        });

        await this.viewService.render(req, res, "/admin-badges", query);
    }
}
