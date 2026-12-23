import { Controller, Get, Header } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Public } from "../auth/decorators/auth.decorator";

@Controller("")
export class RootController {
    constructor(private readonly configService: ConfigService) {}

    @Public()
    @Get("robots.txt")
    @Header("Content-Type", "text/plain; charset=utf-8")
    @Header("Cache-Control", "public, max-age=86400")
    robots() {
        const baseUrl = this.configService.get<string>("baseUrl");
        return [
            "User-agent: *",
            // Next.js scripts and styles stay crawlable: a crawler that
            // renders pages needs them.
            "Disallow: /api",
            `Sitemap: ${baseUrl}/sitemap.xml`,
            "",
        ].join("\n");
    }

    @Public()
    @Get("api/health")
    health() {
        return { status: "ok" };
    }
}
