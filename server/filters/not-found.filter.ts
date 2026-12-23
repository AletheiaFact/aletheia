import {
    ArgumentsHost,
    Catch,
    ExceptionFilter,
    Injectable,
    Logger,
    NotFoundException,
    Optional,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { ViewService } from "../view/view.service";
import { sendErrorPage } from "./error-page";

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
        const status = exception.getStatus();

        if (response.headersSent) {
            return;
        }

        const url = request.originalUrl;
        if (url.startsWith("/api")) {
            this.logger.log(`API URL not found: ${url}`);
            response
                .status(status)
                .json({ status: status, message: "Not Found" });
        } else {
            this.logger.log(`Page not found: ${url}`);
            await sendErrorPage(request, response, status, this.viewService);
        }
    }
}
