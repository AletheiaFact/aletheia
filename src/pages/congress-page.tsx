import { GetServerSideProps, NextPage } from "next";
import { serverSideTranslations } from "next-i18next/serverSideTranslations";
import { useTranslation } from "next-i18next";
import { useSetAtom } from "jotai";
import type { Request } from "express";
import { currentNameSpace } from "../atoms/namespace";
import AffixButton from "../components/AffixButton/AffixButton";
import CongressView from "../components/Congress/CongressView";
import type { CongressQuery } from "../components/Congress/congressFilters";
import Seo from "../components/Seo";
import { NameSpaceEnum } from "../types/Namespace";
import { GetLocale } from "../utils/GetLocale";

interface CongressPageProps {
    nameSpace: NameSpaceEnum;
    href: string;
    initialQuery: CongressQuery;
}

const CongressPage: NextPage<CongressPageProps> = ({
    nameSpace,
    href,
    initialQuery,
}) => {
    const { t } = useTranslation();
    const setCurrentNameSpace = useSetAtom(currentNameSpace);
    setCurrentNameSpace(nameSpace);

    return (
        <>
            <Seo
                title={t("seo:congressTitle")}
                description={t("seo:congressDescription")}
                openGraph={{ url: href }}
            />
            <CongressView initialQuery={initialQuery} />
            <AffixButton />
        </>
    );
};

export const getServerSideProps: GetServerSideProps<CongressPageProps> = async ({
    query,
    locale,
    locales,
    req,
}) => {
    // Nest renders the page, so this is the Express request
    const request = req as unknown as Request;
    const props = JSON.parse(String(query.props));
    const { nameSpace, q, house, party, state, page } = props;
    return {
        props: {
            ...(await serverSideTranslations(
                GetLocale(request, locale, locales)
            )),
            nameSpace: nameSpace || NameSpaceEnum.Main,
            href: `${request.protocol}://${request.get("host")}${request.originalUrl}`,
            // Search and filters from the URL; undefined cannot be serialized
            initialQuery: JSON.parse(
                JSON.stringify({ q, house, party, state, page })
            ),
        },
    };
};

export default CongressPage;
