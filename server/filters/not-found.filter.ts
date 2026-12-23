import {
    ArgumentsHost,
    Catch,
    ExceptionFilter,
    HttpStatus,
    Injectable,
    Logger,
    NotFoundException,
    Optional,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { ViewService } from "../view/view.service";

/**
 * Pages answer 404 at the URL that was asked for. A redirect to /404 would
 * end in a 200, which search engines keep as a "soft 404".
 */
@Injectable()
@Catch(NotFoundException)
export class NotFoundFilter implements ExceptionFilter {
    private readonly logger = new Logger(NotFoundFilter.name);

    constructor(
        // The websocket server has no pages to render.
        @Optional() private readonly viewService?: ViewService
    ) {}

    async catch(exception: NotFoundException, host: ArgumentsHost) {
        const ctx = host.switchToHttp();
        const response = ctx.getResponse<Response>();
        const request = ctx.getRequest<Request>();
        const status = HttpStatus.NOT_FOUND;

        if (response.headersSent) {
            return;
        }

        const url = request.originalUrl;
        response.status(status).setHeader("Cache-Control", "no-cache");

        if (url.startsWith("/api")) {
            this.logger.log(`API URL not found: ${url}`);
            response.json({ status: status, message: "Not Found" });
            return;
        }

        this.logger.log(`Page not found: ${url}`);
        const isFile = /\.[a-z0-9]{2,5}$/i.test(request.path);
        if (isFile || !this.viewService) {
            response.type("text/plain").send("Not Found");
            return;
        }
        try {
            await this.viewService.render(request, response, "/404-page", {});
        } catch (error) {
            this.logger.error(`Could not render the 404 page: ${error}`);
            if (!response.headersSent) {
                response.type("text/plain").send("Not Found");
            }
        }
    }
}
