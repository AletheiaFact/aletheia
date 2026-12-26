import { NextPage } from "next";
import { useTranslation } from "next-i18next";
import { serverSideTranslations } from "next-i18next/serverSideTranslations";
import React from "react";

import InstitutionalPage from "../components/Institutional/InstitutionalPage";
import {
    InstitutionalPagePropsSchema,
    institutionalContent,
} from "../components/Institutional/institutionalContent";
import Seo from "../components/Seo";
import { GetLocale } from "../utils/GetLocale";
import localConfig from "../../config/localConfig";
import { getSiteFeatures } from "../utils/siteFeatures";
import { InstitutionalPageId } from "../../lib/institutional-pages";

const InstitutionalPageView: NextPage<{ page: InstitutionalPageId }> = ({
    page,
}) => {
    const { t } = useTranslation();
    const { namespace } = institutionalContent[page];
    return (
        <>
            <Seo
                title={t(`${namespace}:title`)}
                description={t(`${namespace}:lead`)}
            />
            <InstitutionalPage page={page} />
        </>
    );
};

export async function getServerSideProps({ query, locale, locales, req }) {
    if (!getSiteFeatures(localConfig).showAboutPage) {
        return { notFound: true };
    }
    locale = GetLocale(req, locale, locales);
    const props = InstitutionalPagePropsSchema.safeParse(
        JSON.parse(query.props)
    );
    if (!props.success) {
        return { notFound: true };
    }
    return {
        props: {
            ...(await serverSideTranslations(locale)),
            href: req.protocol + "://" + req.get("host") + req.originalUrl,
            page: props.data.page,
        },
    };
}

export default InstitutionalPageView;
