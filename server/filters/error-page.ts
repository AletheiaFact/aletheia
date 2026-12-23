import { Logger } from "@nestjs/common";
import type { Request, Response } from "express";
import type { ViewService } from "../view/view.service";

const logger = new Logger("ErrorPage");

/**
 * Shows the error page at the URL that was asked for, with the real status.
 * A redirect to /404 ends in a 200, which search engines keep as a "soft 404"
 * and which hides an outage from them and from our monitoring.
 */
export async function sendErrorPage(
    request: Request,
    response: Response,
    status: number,
    viewService?: ViewService
): Promise<void> {
    response.status(status).setHeader("Cache-Control", "no-cache");

    const isFile = /\.[a-z0-9]{2,5}$/i.test(request.path);
    if (viewService && !isFile) {
        try {
            await viewService.render(request, response, "/404-page", {});
            return;
        } catch (error) {
            logger.error(`Could not render the error page: ${error}`);
        }
    }
    if (!response.headersSent) {
        response
            .type("text/plain")
            .send(status === 404 ? "Not Found" : "Something went wrong");
    }
}
