import { Injectable, NestMiddleware } from "@nestjs/common";
import { Request, Response, NextFunction } from "express";
import { DEFAULT_LOCALE, isSiteLocale, SiteLocale } from "../../lib/locales";

/**
 * Sets the language of the request. The prefix in the URL decides; without
 * one, the visitor's `default_language` cookie does, then the default.
 */
@Injectable()
export class GetLanguageMiddleware implements NestMiddleware {
    use(
        req: Request & { language: string; urlLocale?: SiteLocale },
        res: Response,
        next: NextFunction
    ) {
        const cookie = req.cookies?.default_language;
        req.language =
            req.urlLocale ?? (isSiteLocale(cookie) ? cookie : DEFAULT_LOCALE);
        next();
    }
}
