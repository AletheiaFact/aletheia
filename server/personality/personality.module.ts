import { DynamicModule, Module } from "@nestjs/common";
import { MongoPersonalityService } from "./mongo/personality.service";
import { PostgresPersonalityService } from "./postgres/personality.service";
import { MongooseModule } from "@nestjs/mongoose";
import {
    Personality,
    PersonalitySchema,
} from "./mongo/schemas/personality.schema";
import { UtilService } from "../util";
import { WikidataModule } from "../wikidata/wikidata.module";
import { ClaimReviewModule } from "../claim-review/claim-review.module";
import { ClaimRevisionModule } from "../claim/claim-revision/claim-revision.module";
import { HistoryModule } from "../history/history.module";
import { PersonalityController } from "./personality.controller";
import { WinstonLogger } from "../winstonLogger";
import { ViewModule } from "../view/view.module";
import { ConfigModule } from "@nestjs/config";
import { CaptchaModule } from "../captcha/captcha.module";
import { AbilityModule } from "../auth/ability/ability.module";
import { FeatureFlagModule } from "../feature-flag/feature-flag.module";
import { personalityServiceProvider } from "./personality.provider";
import dbConfig from "../config/db.config";

const PersonalityModel = MongooseModule.forFeature([
    {
        name: Personality.name,
        schema: PersonalitySchema,
    },
]);

@Module({})
export class PersonalityModule {
    static register(): DynamicModule {
        const imports: any[] = [];
        const providers: any[] = [personalityServiceProvider];

        if (dbConfig.type === "mongodb") {
            imports.push(PersonalityModel);
            providers.push(MongoPersonalityService);
        } else if (dbConfig.type === "postgres") {
            providers.push(PostgresPersonalityService);
        } else {
            throw new Error("Invalid DB_TYPE in configuration");
        }

        return {
            module: PersonalityModule,
            imports: [
                ...imports,
                WikidataModule,
                ClaimReviewModule,
                ClaimRevisionModule.register(),
                HistoryModule,
                ViewModule,
                ConfigModule,
                AbilityModule,
                CaptchaModule,
                FeatureFlagModule,
            ],
            providers: [...providers, UtilService, WinstonLogger],
            controllers: [PersonalityController],
            exports: ["PersonalityService"],
        };
    }
}
