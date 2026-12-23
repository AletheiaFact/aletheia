import { Request, Response } from "express";
import * as bodyParser from "body-parser";
import { Injectable, NestMiddleware } from "@nestjs/common";

@Injectable()
export class JsonBodyMiddleware implements NestMiddleware {
    use(
        req: Request & { disableBodyParser?: boolean },
        res: Response,
        next: () => any
    ) {
        if (!req["disableBodyParser"]) {
            // The default (100kb) is less than one long speech.
            const limit = req.originalUrl.startsWith("/api/congress/")
                ? "5mb"
                : "100kb";
            bodyParser.json({ limit })(req, res, next);
        } else {
            next();
        }
    }
}
