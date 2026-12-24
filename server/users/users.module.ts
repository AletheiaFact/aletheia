import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { User, UserSchema } from "./mongo/schemas/user.schema";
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
import { usersServiceProvider } from "./users.provider";
import { MongoUsersService } from "./mongo/users.service";
import { PostgresUsersService } from "./postgres/users.service";
import dbConfig from "../config/db.config";

const UserModel = MongooseModule.forFeature([
    {
        name: User.name,
        schema: UserSchema,
    },
]);

@Module({
    imports: [
        ...(dbConfig.type === "mongodb" ? [UserModel] : []),
        ViewModule,
        OryModule,
        ConfigModule,
        AbilityModule,
        NotificationModule,
        HistoryModule,
        ReviewTaskStageHistoryModule,
        CaptchaModule,
    ],
    exports: [
        "UsersService",
        ...(dbConfig.type === "mongodb" ? [UserModel] : []),
    ],
    controllers: [UsersController],
    providers: [
        usersServiceProvider,
        dbConfig.type === "postgres" ? PostgresUsersService : MongoUsersService,
        UtilService,
        SessionGuard,
        M2MGuard,
    ],
})
export class UsersModule {}
