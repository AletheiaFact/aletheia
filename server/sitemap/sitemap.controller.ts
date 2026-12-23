import { Controller, Get, Header } from "@nestjs/common";
import { z } from "zod";
import { SitemapService } from "./sitemap.service";
import { Public } from "../auth/decorators/auth.decorator";
import { ZodParam } from "../common/validation";

const SitemapFileSchema = z.string().max(40);

@Controller("/")
export class SitemapController {
    constructor(private readonly sitemapService: SitemapService) {}

    @Public()
    @Get("sitemap.xml")
    @Header("Content-Type", "application/xml; charset=utf-8")
    @Header("Cache-Control", "public, max-age=3600")
    getIndex() {
        return this.sitemapService.getIndex();
    }

    @Public()
    @Get("sitemaps/:file.xml")
    @Header("Content-Type", "application/xml; charset=utf-8")
    @Header("Cache-Control", "public, max-age=3600")
    getFile(@ZodParam("file", SitemapFileSchema) file: string) {
        return this.sitemapService.getFile(file);
    }
}
