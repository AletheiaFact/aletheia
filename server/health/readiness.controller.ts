import { Controller, Get, Header, HttpStatus, Res } from "@nestjs/common";
import { SkipThrottle } from "@nestjs/throttler";
import type { Response } from "express";
import { Public } from "../auth/decorators/auth.decorator";
import { ReadinessReport, ReadinessService } from "./readiness.service";

@SkipThrottle()
@Controller("api/health")
export class ReadinessController {
    constructor(private readonly readiness: ReadinessService) {}

    @Public()
    @Get("ready")
    @Header("Cache-Control", "no-store")
    async ready(
        @Res({ passthrough: true }) response: Response
    ): Promise<ReadinessReport> {
        const report = await this.readiness.check();
        if (report.status === "error") {
            response.status(HttpStatus.SERVICE_UNAVAILABLE);
        }
        return report;
    }
}
