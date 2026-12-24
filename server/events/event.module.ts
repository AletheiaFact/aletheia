import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { Event, EventSchema } from "./mongo/schemas/event.schema";
import { EventsController } from "./event.controller";
import { ConfigModule } from "@nestjs/config";
import { ViewModule } from "../view/view.module";
import { ClaimReviewModule } from "../claim-review/claim-review.module";
import { TopicModule } from "../topic/topic.module";
import { AbilityModule } from "../auth/ability/ability.module";
import { Topic, TopicSchema } from "../topic/mongo/schemas/topic.schema";
import { FeatureFlagModule } from "../feature-flag/feature-flag.module";
import { CaptchaModule } from "../captcha/captcha.module";
import { OrganizationModule } from "../organization/organization.module";
import { eventsServiceProvider } from "./event.provider";
import { MongoEventsService } from "./mongo/event.service";
import { PostgresEventsService } from "./postgres/event.service";
import dbConfig from "../config/db.config";

const EventModel = MongooseModule.forFeature([
    {
        name: Event.name,
        schema: EventSchema,
    },
    {
        name: Topic.name,
        schema: TopicSchema,
    },
]);

@Module({
    imports: [
        ...(dbConfig.type === "mongodb" ? [EventModel] : []),
        ConfigModule,
        ViewModule,
        AbilityModule,
        ClaimReviewModule,
        TopicModule.register(),
        FeatureFlagModule,
        CaptchaModule,
        OrganizationModule,
    ],
    controllers: [EventsController],
    providers: [
        eventsServiceProvider,
        dbConfig.type === "postgres"
            ? PostgresEventsService
            : MongoEventsService,
    ],
    exports: ["EventsService"],
})
export class EventsModule {}
