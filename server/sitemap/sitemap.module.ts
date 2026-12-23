import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { FeatureFlagModule } from "../feature-flag/feature-flag.module";
import { PublicContentModule } from "../public-content/public-content.module";
import { SitemapController } from "./sitemap.controller";
import { SitemapService } from "./sitemap.service";

@Module({
    imports: [ConfigModule, FeatureFlagModule, PublicContentModule],
    controllers: [SitemapController],
    providers: [SitemapService],
})
export class SitemapModule {}
