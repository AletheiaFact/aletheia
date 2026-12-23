/**
 * Languages the public site is served in, and how each one appears in a URL.
 *
 * The default language has no prefix (`/claim/x`); every other language is a
 * path prefix (`/en/claim/x`). `next-i18next.config.js` keeps its own copy of
 * the list because Next loads it as plain CommonJS; `locales.spec.ts` fails
 * when the two differ.
 */
export const DEFAULT_LOCALE = "pt";
export const SITE_LOCALES = ["pt", "en"] as const;

export type SiteLocale = typeof SITE_LOCALES[number];

/** Open Graph wants language_TERRITORY. */
export const OPEN_GRAPH_LOCALES: Record<SiteLocale, string> = {
    pt: "pt_BR",
    en: "en_US",
};

export const isSiteLocale = (value: unknown): value is SiteLocale =>
    (SITE_LOCALES as readonly unknown[]).includes(value);

/** `/claim/x` → `/en/claim/x`; the default language keeps the path as it is. */
export function localizePath(path: string, locale: SiteLocale): string {
    if (locale === DEFAULT_LOCALE) {
        return path;
    }
    return path === "/" ? `/${locale}` : `/${locale}${path}`;
}

/**
 * Splits the language prefix from a request URL (path and query string).
 * `locale` is null when the URL has no prefix.
 */
export function splitLocalePrefix(url: string): {
    locale: SiteLocale | null;
    url: string;
} {
    const match = /^\/([a-z]{2})(?=[/?#]|$)/.exec(url);
    if (!match || !isSiteLocale(match[1])) {
        return { locale: null, url };
    }
    const rest = url.slice(match[0].length);
    return {
        locale: match[1],
        url: rest.startsWith("/") ? rest : `/${rest}`,
    };
}

/**
 * The hreflang set of a page: every language plus x-default. All versions of
 * a page carry the same set, which is what makes the links reciprocal.
 */
export function localeAlternates(
    origin: string,
    path: string
): { lang: string; url: string }[] {
    return [
        ...SITE_LOCALES.map((lang) => ({
            lang: lang as string,
            url: origin + localizePath(path, lang),
        })),
        { lang: "x-default", url: origin + localizePath(path, DEFAULT_LOCALE) },
    ];
}
