import React from "react";
import { DocumentMeta, toScriptJson } from "../../lib/document-meta";

/**
 * Head tags that depend only on the page's URL and content, rendered once on
 * the server by `_document.tsx`. They are not in the client bundle.
 */
export const documentMetaTags = (meta?: DocumentMeta | null) => {
    if (!meta) {
        return null;
    }
    const { canonical, image, jsonLd } = meta;
    return (
        <>
            <meta
                name="robots"
                content={
                    meta.indexable
                        ? "index, follow, max-image-preview:large"
                        : "noindex, follow"
                }
            />
            {canonical && (
                <>
                    <link rel="canonical" href={canonical} />
                    <meta property="og:url" content={canonical} />
                </>
            )}
            {meta.alternates?.map(({ lang, url }) => (
                <link key={lang} rel="alternate" hrefLang={lang} href={url} />
            ))}
            <meta property="og:site_name" content="AletheiaFact.org" />
            <meta property="og:type" content={meta.type ?? "website"} />
            {meta.locale && <meta property="og:locale" content={meta.locale} />}
            {meta.alternateLocales?.map((locale) => (
                <meta
                    key={locale}
                    property="og:locale:alternate"
                    content={locale}
                />
            ))}
            <meta property="og:image" content={image.url} />
            <meta property="og:image:type" content="image/png" />
            <meta property="og:image:width" content="1200" />
            <meta property="og:image:height" content="630" />
            <meta property="og:image:alt" content={image.alt} />
            <meta name="twitter:card" content="summary_large_image" />
            <meta name="twitter:site" content="@aletheiafact" />
            {jsonLd && (
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{ __html: toScriptJson(jsonLd) }}
                />
            )}
        </>
    );
};
