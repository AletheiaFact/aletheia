import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { PageMetaService } from "./page-meta.service";
import { PublicContentService } from "./public-content.service";

@Module({
    imports: [ConfigModule],
    providers: [PublicContentService, PageMetaService],
    exports: [PublicContentService, PageMetaService],
})
export class PublicContentModule {}
