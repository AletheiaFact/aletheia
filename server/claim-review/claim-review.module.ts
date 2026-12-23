import { Module, forwardRef } from "@nestjs/common";
import {
    ClaimReview,
    ClaimReviewSchema,
} from "./mongo/schemas/claim-review.schema";
import { MongooseModule } from "@nestjs/mongoose";
import { ClaimReviewController } from "./claim-review.controller";
import { UtilService } from "../util";
import { ConfigModule } from "@nestjs/config";
import { HistoryModule } from "../history/history.module";
import { SentenceModule } from "../claim/types/sentence/sentence.module";
import { CaptchaModule } from "../captcha/captcha.module";
import { AbilityModule } from "../auth/ability/ability.module";
import { ImageModule } from "../claim/types/image/image.module";
import { EditorParseModule } from "../editor-parse/editor-parse.module";
import { WikidataModule } from "../wikidata/wikidata.module";
import { claimReviewServiceProvider } from "./claim-review.provider";
import { MongoClaimReviewService } from "./mongo/claim-review.service";
import { PostgresClaimReviewService } from "./postgres/claim-review.service";
import dbConfig from "../config/db.config";

export const ClaimReviewModel = MongooseModule.forFeature([
    {
        name: ClaimReview.name,
        schema: ClaimReviewSchema,
    },
]);

@Module({
    imports: [
        ...(dbConfig.type === "mongodb" ? [ClaimReviewModel] : []),
        HistoryModule,
        ConfigModule,
        forwardRef(() => SentenceModule),
        CaptchaModule,
        AbilityModule,
        ImageModule,
        EditorParseModule,
        WikidataModule,
    ],
    providers: [
        UtilService,
        claimReviewServiceProvider,
        dbConfig.type === "postgres"
            ? PostgresClaimReviewService
            : MongoClaimReviewService,
    ],
    exports: ["ClaimReviewService"],
    controllers: [ClaimReviewController],
})
export class ClaimReviewModule {}
