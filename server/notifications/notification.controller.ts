import {
    Body,
    Controller,
    ForbiddenException,
    Get,
    Param,
    Post,
    Req,
} from "@nestjs/common";
import { NotificationService } from "./notifications.service";
import { ApiTags } from "@nestjs/swagger";
import { ConfigService } from "@nestjs/config";
import type { BaseRequest } from "../types";
import { isSelf } from "../auth/viewer";

@Controller()
export class NotificationController {
    constructor(
        private readonly notificationService: NotificationService,
        private configService: ConfigService
    ) {}

    @ApiTags("notifications")
    @Post("api/notification")
    sendNotification(@Body() body: { subscriberId: string; payload: any }) {
        const { subscriberId, payload } = body;
        return this.notificationService.sendNotification(subscriberId, payload);
    }

    @Post("api/topic-subscription")
    createTopic(@Body() body: { key: string; name: string }) {
        return this.notificationService.createTopic(body.key, body.name);
    }

    @Post("api/topic-subscription/:key/subscribers")
    addSubscriberToTopic(
        @Param("key") key: string,
        @Body("subscriberId") subscriberId: string[]
    ) {
        return this.notificationService.addTopicSubscriber(key, subscriberId);
    }

    @Get("api/notification/token/:subscriberId")
    async getTokens(
        @Param("subscriberId") subscriberId: string,
        @Req() req: BaseRequest
    ) {
        // The token opens a user's notification feed, so only their own
        if (!isSelf(req, subscriberId)) throw new ForbiddenException();

        const hmacHash =
            this.notificationService.generateHmacHash(subscriberId);
        const applicationIdentifier = this.configService.get<string>(
            "novu.application_identifier"
        );

        return {
            hmacHash,
            applicationIdentifier,
        };
    }
}
