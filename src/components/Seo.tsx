import Head from "next/head";
import { useTranslation } from "next-i18next";
import React from "react";

interface SeoProps {
    title?: string;
    description?: string;
}

const MAX_TITLE_LENGTH = 65;
const MAX_DESCRIPTION_LENGTH = 200;

const truncate = (text: string, length: number) => {
    // Array.from keeps emoji and other surrogate pairs in one piece.
    const characters = Array.from(text.replace(/\s+/g, " ").trim());
    return characters.length > length
        ? `${characters
              .slice(0, length - 1)
              .join("")
              .trimEnd()}…`
        : characters.join("");
};

/**
 * Title and description of a page, for the tab, search results and link
 * previews. The other tags (canonical, languages, share image, structured
 * data) come from the server: see DocumentMetaTags.
 */
const Seo = ({ title, description }: SeoProps) => {
    const { t } = useTranslation();
    const siteName = t("seo:siteName");
    const pageTitle = title
        ? `${truncate(
              title,
              MAX_TITLE_LENGTH - siteName.length - 3
          )} | ${siteName}`
        : siteName;
    const pageDescription =
        description && truncate(description, MAX_DESCRIPTION_LENGTH);

    return (
        <Head>
            <title key="title">{pageTitle}</title>
            <meta
                key="og:title"
                property="og:title"
                content={title ? truncate(title, 110) : siteName}
            />
            {pageDescription && (
                <meta
                    key="description"
                    name="description"
                    content={pageDescription}
                />
            )}
            {pageDescription && (
                <meta
                    key="og:description"
                    property="og:description"
                    content={pageDescription}
                />
            )}
        </Head>
    );
};

export default Seo;
