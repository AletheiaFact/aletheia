import {
    Body,
    ConflictException,
    Controller,
    Delete,
    Get,
    Header,
    Param,
    Post,
    Put,
    Query,
    Req,
    Res,
    UnprocessableEntityException,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { UsersService } from "./users.service";
import { parse } from "url";
import { ViewService } from "../view/view.service";
import { ConfigService } from "@nestjs/config";
import type { BaseRequest } from "../types";
import { Types } from "mongoose";
import { CreateUserDTO } from "./dto/create-user.dto";
import { UpdateUserDTO } from "./dto/update-user.dto";
import { ApiTags } from "@nestjs/swagger";
import { UtilService } from "../util";
import { GetUsersDTO } from "./dto/get-users.dto";
import { Public, AdminOnly, Auth } from "../auth/decorators/auth.decorator";
import { administersUser, isSelf } from "../auth/viewer";
import { CaptchaService } from "../captcha/captcha.service";

// TODO: check permissions for routes
@Controller(":namespace?")
export class UsersController {
    constructor(
        private readonly usersService: UsersService,
        private viewService: ViewService,
        private configService: ConfigService,
        private readonly util: UtilService,
        private readonly captchaService: CaptchaService
    ) {}

    @ApiTags("pages")
    @Get("login")
    @Public()
    public async login(@Req() req: Request, @Res() res: Response) {
        const parsedUrl = parse(req.url, true);
        const authType = this.configService.get<string>("authentication_type");

        const queryObject = Object.assign(parsedUrl.query, { authType });
        await this.viewService.render(req, res, "/login", queryObject);
    }

    @ApiTags("pages")
    @Get("sign-up")
    @Public()
    public async signUp(@Req() req: Request, @Res() res: Response) {
        const parsedUrl = parse(req.url, true);
        const sitekey = this.configService.get<string>("recaptcha_sitekey");
        const captcha = this.captchaService.getClientConfig();
        await this.viewService.render(
            req,
            res,
            "/sign-up",
            Object.assign(parsedUrl.query, { sitekey, captcha })
        );
    }

    @ApiTags("user")
    @Post("api/user/register")
    @Public()
    public async register(@Body() createUserDto: CreateUserDTO) {
        const validateCaptcha = await this.captchaService.validate(
            createUserDto.recaptcha
        );
        if (!validateCaptcha) {
            throw new UnprocessableEntityException("Error validating captcha");
        }

        try {
            return await this.usersService.register(createUserDto);
        } catch (errorResponse) {
            const { error } =
                (errorResponse as {
                    error?: { status?: number; message?: string };
                }) ?? {};
            if (error?.status === 409) {
                // Ory identity already exists
                throw new ConflictException(error?.message);
            }
            // Problems saving in database
            throw new UnprocessableEntityException(error?.message);
        }
    }

    @ApiTags("admin")
    @Get("admin")
    @AdminOnly()
    public async admin(@Req() req: Request, @Res() res: Response) {
        const nameSpace = req.params.namespace;
        const parsedUrl = parse(req.url, true);
        const users = await this.usersService.findAll({
            searchName: "",
            project: {
                _id: 1,
                email: 1,
                name: 1,
                role: 1,
                badges: 1,
                state: 1,
                totp: 1,
                namespaces: 1,
            },
            nameSpaceSlug: nameSpace,
        });

        const queryObject = Object.assign(parsedUrl.query, {
            users,
            nameSpace,
        });

        await this.viewService.render(req, res, "/admin-page", queryObject);
    }

    @ApiTags("user")
    @Put("api/user/password-change")
    @Auth()
    async changePassword(@Req() req: BaseRequest, @Res() res: Response) {
        await this.usersService.registerPasswordChange(
            new Types.ObjectId(req.user._id)
        );
        res.status(200).json({
            success: true,
            message: "Password reset successful",
        });
    }

    @ApiTags("user")
    @Put("api/user/:id")
    @AdminOnly()
    async updateUser(
        @Param("id") userId: string,
        @Body() updates: UpdateUserDTO,
        @Res() res: Response,
        @Req() request: BaseRequest
    ) {
        const user = await this.usersService.getById(userId);

        const shouldEdit = this.util.canEditUser(user, request);

        if (!shouldEdit) {
            res.status(403).json({
                message: "Unauthorized to edit this user",
            });
            return;
        }

        await this.usersService.updateUser(new Types.ObjectId(userId), updates);
        res.status(200).json({
            success: true,
            message: "User updated successfully",
        });
    }

    @ApiTags("pages")
    @Get("profile")
    @Auth()
    public async profile(@Req() req: BaseRequest, @Res() res: Response) {
        const parsedUrl = parse(req.url, true);
        const user = await this.usersService.getById(req.user._id);

        const queryObject = Object.assign(parsedUrl.query, {
            user,
            nameSpace: req.params.namespace,
        });

        await this.viewService.render(req, res, "/profile-page", queryObject);
    }

    @ApiTags("user")
    @Delete("api/me")
    @Auth({ allowM2M: false })
    async deleteMyAccount(@Req() req: BaseRequest, @Res() res: Response) {
        await this.usersService.deleteAccount(req.user._id);
        res.status(200).json({
            success: true,
            message: "Account deleted successfully",
        });
    }

    @ApiTags("user")
    @Get("api/user")
    @Header("Cache-Control", "private, max-age=60, must-revalidate")
    @Auth()
    public async getAll(@Query() getUsers: GetUsersDTO) {
        // The fields are the server's choice, whatever the query asks for
        return this.usersService.findAll({ ...getUsers, project: undefined });
    }

    @ApiTags("user")
    @Get("api/user/ory/:id")
    @Auth()
    @Header("Cache-Control", "private, max-age=60, must-revalidate")
    public async getByOryId(
        @Param("id") oryId: string,
        @Req() req: BaseRequest
    ) {
        return this.visibleRecord(
            await this.usersService.getByOryId(oryId),
            req
        );
    }

    @ApiTags("user")
    @Get("api/user/:id")
    @Auth()
    @Header("Cache-Control", "private, max-age=60, must-revalidate")
    public async getUser(@Param("id") userId: string, @Req() req: BaseRequest) {
        const value = new Types.ObjectId(userId);
        return this.visibleRecord(await this.usersService.getById(value), req);
    }

    /**
     * The whole record for the user it belongs to and for admins, the name
     * and badges for everyone else.
     */
    private visibleRecord(user: any, req: BaseRequest) {
        if (!user || isSelf(req, user._id) || administersUser(req, user)) {
            return user;
        }
        return { _id: user._id, name: user.name, badges: user.badges };
    }
}
