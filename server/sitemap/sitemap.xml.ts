export interface SitemapFile {
    url: string;
    lastmod?: string;
}

export interface SitemapUrl {
    url: string;
    lastmod?: string;
    /** The same page in every language, itself included. */
    alternates: { lang: string; url: string }[];
}

const ENTITIES: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&apos;",
};

export const escapeXml = (value: string): string =>
    value.replace(/[&<>"']/g, (char) => ENTITIES[char]);

const HEADER = '<?xml version="1.0" encoding="UTF-8"?>\n';
const NAMESPACE = 'xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"';

const lastmodTag = (lastmod?: string) =>
    lastmod ? `<lastmod>${lastmod}</lastmod>` : "";

export function renderSitemapIndex(files: SitemapFile[]): string {
    const body = files.map(
        ({ url, lastmod }) =>
            `<sitemap><loc>${escapeXml(url)}</loc>${lastmodTag(
                lastmod
            )}</sitemap>\n`
    );
    return `${HEADER}<sitemapindex ${NAMESPACE}>\n${body.join(
        ""
    )}</sitemapindex>\n`;
}

export function renderSitemap(urls: SitemapUrl[]): string {
    const body = urls.map(({ url, lastmod, alternates }) => {
        const links = alternates.map(
            (alternate) =>
                `<xhtml:link rel="alternate" hreflang="${
                    alternate.lang
                }" href="${escapeXml(alternate.url)}"/>`
        );
        return `<url><loc>${escapeXml(url)}</loc>${lastmodTag(
            lastmod
        )}${links.join("")}</url>\n`;
    });
    return `${HEADER}<urlset ${NAMESPACE} xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${body.join(
        ""
    )}</urlset>\n`;
}
