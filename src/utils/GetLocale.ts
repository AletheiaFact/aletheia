import { DEFAULT_LOCALE, isSiteLocale } from "../../lib/locales";

/**
 * The language to render a page in. GetLanguageMiddleware already resolved it
 * from the URL prefix, the visitor's cookie and the default, in that order.
 */
export const GetLocale = (req, locale?, _locales?) => {
    if (isSiteLocale(req?.language)) {
        return req.language;
    }
    return isSiteLocale(locale) ? locale : DEFAULT_LOCALE;
};
