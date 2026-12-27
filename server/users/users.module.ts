import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { User, UserSchema } from "./schemas/user.schema";
import { UsersService } from "./users.service";
import { UsersController } from "./users.controller";
import { ViewModule } from "../view/view.module";
import OryModule from "../auth/ory/ory.module";
import { ConfigModule } from "@nestjs/config";
import { AbilityModule } from "../auth/ability/ability.module";
import { UtilService } from "../util";
import { NotificationModule } from "../notifications/notifications.module";
import { HistoryModule } from "../history/history.module";
import { SessionGuard } from "../auth/session.guard";
import { M2MGuard } from "../auth/m2m.guard";
import { CaptchaModule } from "../captcha/captcha.module";
import { ReviewTaskStageHistoryModule } from "../review-task/review-task-stage-history.module";

const UserModel = MongooseModule.forFeature([
    {
        name: User.name,
        schema: UserSchema,
    },
]);

@Module({
    imports: [
        UserModel,
        ViewModule,
        OryModule,
        ConfigModule,
        AbilityModule,
        NotificationModule,
        HistoryModule,
        ReviewTaskStageHistoryModule,
        CaptchaModule,
    ],
    exports: [UsersService, UserModel],
    controllers: [UsersController],
    providers: [UsersService, UtilService, SessionGuard, M2MGuard],
})
export class UsersModule {}
