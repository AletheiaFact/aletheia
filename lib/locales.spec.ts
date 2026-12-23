import {
    isSiteLocale,
    localizePath,
    SITE_LOCALES,
    splitLocalePrefix,
} from "./locales";

describe("site locales", () => {
    it("matches the list next-i18next loads", () => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { i18n } = require("../next-i18next.config");
        expect([...i18n.locales].sort()).toEqual([...SITE_LOCALES].sort());
    });

    it("prefixes every language but the default", () => {
        expect(localizePath("/claim/x", "pt")).toBe("/claim/x");
        expect(localizePath("/claim/x", "en")).toBe("/en/claim/x");
        expect(localizePath("/", "en")).toBe("/en");
        expect(localizePath("/", "pt")).toBe("/");
    });

    it.each([
        ["/en", "en", "/"],
        ["/en/", "en", "/"],
        ["/en?page=2", "en", "/?page=2"],
        ["/en/claim/x?a=1", "en", "/claim/x?a=1"],
        ["/pt/claim/x", "pt", "/claim/x"],
        ["/enquete", null, "/enquete"],
        ["/fr/claim/x", null, "/fr/claim/x"],
        ["/", null, "/"],
    ])("splits %s", (url, locale, rest) => {
        expect(splitLocalePrefix(url)).toEqual({ locale, url: rest });
    });

    it("rejects anything outside the list", () => {
        expect(isSiteLocale("fr")).toBe(false);
        expect(isSiteLocale(undefined)).toBe(false);
    });
});
