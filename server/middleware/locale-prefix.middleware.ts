import type { NextFunction, Request, Response } from "express";
import {
    DEFAULT_LOCALE,
    localizePath,
    SiteLocale,
    splitLocalePrefix,
} from "../../lib/locales";

type LocalizedRequest = Request & { urlLocale?: SiteLocale };

/**
 * Serves every page under a language prefix (`/en/claim/x`) without
 * registering each route twice: the prefix is removed before Nest matches the
 * route and kept in `req.urlLocale`, where GetLanguageMiddleware reads it.
 *
 * It must run before the router, so it is registered with `app.use` in
 * main.ts and not with a MiddlewareConsumer. A namespace whose slug equals a
 * language code cannot be reached.
 */
export function localePrefixMiddleware(
    req: LocalizedRequest,
    res: Response,
    next: NextFunction
) {
    const { locale, url } = splitLocalePrefix(req.url);
    if (!locale || /^\/(api|_next)(\/|$)/.test(url)) {
        return next();
    }
    if (locale === DEFAULT_LOCALE) {
        // One URL per page: the default language lives at the bare path.
        // `url` starts with one slash only, so this cannot leave the site.
        return res.redirect(301, url.replace(/^\/+/, "/"));
    }

    req.urlLocale = locale;
    req.url = url;

    // A redirect inside the site keeps the visitor's language.
    const redirect = res.redirect.bind(res) as (
        status: number,
        url: string
    ) => void;
    res.redirect = ((...args: [string] | [number, string]) => {
        const [status, target] =
            args.length === 1 ? [302, args[0]] : [args[0], args[1]];
        const isSitePath = /^\/(?!\/)/.test(target);
        redirect(
            status,
            isSitePath && !splitLocalePrefix(target).locale
                ? localizePath(target, locale)
                : target
        );
    }) as Response["redirect"];

    next();
}
