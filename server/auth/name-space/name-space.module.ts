import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { NameSpace, NameSpaceSchema } from "./mongo/schemas/name-space.schema";
import { NameSpaceController } from "./name-space.controller";
import { UsersModule } from "../../users/users.module";
import { ViewModule } from "../../view/view.module";
import { AbilityModule } from "../../auth/ability/ability.module";
import { ConfigModule } from "@nestjs/config";
import { NotificationModule } from "../../notifications/notifications.module";
import { CaptchaModule } from "../../captcha/captcha.module";
import { nameSpaceServiceProvider } from "./name-space.provider";
import { MongoNameSpaceService } from "./mongo/name-space.service";
import { PostgresNameSpaceService } from "./postgres/name-space.service";
import dbConfig from "../../config/db.config";

const NameSpaceModel = MongooseModule.forFeature([
    {
        name: NameSpace.name,
        schema: NameSpaceSchema,
    },
]);

@Module({
    imports: [
        ...(dbConfig.type === "mongodb" ? [NameSpaceModel] : []),
        UsersModule,
        ViewModule,
        AbilityModule,
        ConfigModule,
        NotificationModule,
        CaptchaModule,
    ],
    providers: [
        nameSpaceServiceProvider,
        dbConfig.type === "postgres"
            ? PostgresNameSpaceService
            : MongoNameSpaceService,
    ],
    exports: ["NameSpaceService"],
    controllers: [NameSpaceController],
})
export class NameSpaceModule {}
