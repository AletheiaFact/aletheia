import { DynamicModule, Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { MongooseModule } from "@nestjs/mongoose";
import { AbilityModule } from "../auth/ability/ability.module";
import { CaptchaModule } from "../captcha/captcha.module";
import {
    ClaimReview,
    ClaimReviewSchema,
} from "../claim-review/schemas/claim-review.schema";
import { ClaimModule } from "../claim/claim.module";
import dbConfig from "../config/db.config";
import { FeatureFlagModule } from "../feature-flag/feature-flag.module";
import {
    Personality,
    PersonalitySchema,
} from "../personality/mongo/schemas/personality.schema";
import { PersonalityModule } from "../personality/personality.module";
import { ReviewTaskModule } from "../review-task/review-task.module";
import { ViewModule } from "../view/view.module";
import { CongressFilingService } from "./congress-filing.service";
import { CongressMembersService } from "./congress-members.service";
import { CongressPageController } from "./congress-page.controller";
import { CongressController } from "./congress.controller";
import {
    congressReadServiceProvider,
    congressServiceProvider,
} from "./congress.provider";
import { MongoCongressReadService } from "./mongo/congress-read.service";
import { MongoCongressService } from "./mongo/congress.service";
import {
    CongressDraft,
    CongressDraftSchema,
} from "./mongo/schemas/congress-draft.schema";
import {
    CongressMember,
    CongressMemberSchema,
} from "./mongo/schemas/congress-member.schema";
import {
    CongressSpeech,
    CongressSpeechSchema,
} from "./mongo/schemas/congress-speech.schema";
import {
    PostgresCongressReadService,
    PostgresCongressService,
} from "./postgres/congress.service";

const CongressModels = MongooseModule.forFeature([
    { name: CongressMember.name, schema: CongressMemberSchema },
    { name: CongressSpeech.name, schema: CongressSpeechSchema },
    { name: CongressDraft.name, schema: CongressDraftSchema },
    { name: Personality.name, schema: PersonalitySchema },
    { name: ClaimReview.name, schema: ClaimReviewSchema },
]);

@Module({})
export class CongressModule {
    static register(): DynamicModule {
        const isMongo = dbConfig.type === "mongodb";
        return {
            module: CongressModule,
            imports: [
                ...(isMongo ? [CongressModels] : []),
                ClaimModule.register(),
                PersonalityModule.register(),
                ReviewTaskModule,
                AbilityModule,
                FeatureFlagModule,
                ConfigModule,
                CaptchaModule,
                ViewModule,
            ],
            controllers: [CongressController, CongressPageController],
            providers: [
                ...(isMongo
                    ? [MongoCongressService, MongoCongressReadService]
                    : [PostgresCongressService, PostgresCongressReadService]),
                congressServiceProvider,
                congressReadServiceProvider,
                CongressMembersService,
                CongressFilingService,
            ],
        };
    }
}
