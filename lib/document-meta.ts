/**
 * What `_document.tsx` writes in the head for crawlers and link previews.
 * PageMetaService builds it on the server; the page's own title and
 * description come from the `Seo` component.
 */
export interface DocumentMeta {
    indexable: boolean;
    canonical?: string;
    alternates?: { lang: string; url: string }[];
    type?: string;
    locale?: string;
    alternateLocales?: string[];
    image: { url: string; alt: string };
    /** Used by the page's `Seo` in place of its generic description. */
    description?: string;
    jsonLd?: Record<string, unknown>;
}

/**
 * JSON for a script element. `<` is escaped so that text such as
 * `</script>` in a checked sentence cannot end the element.
 */
export const toScriptJson = (value: unknown): string =>
    JSON.stringify(value)
        .replace(/</g, "\\u003c")
        .replace(/\u2028/g, "\\u2028")
        .replace(/\u2029/g, "\\u2029");
