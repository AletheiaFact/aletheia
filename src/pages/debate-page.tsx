import { InferGetServerSidePropsType, NextPage } from "next";
import { serverSideTranslations } from "next-i18next/serverSideTranslations";
import React from "react";
import { GetLocale } from "../utils/GetLocale";
import DebateView from "../components/Debate/DebateView";

import { useDispatch } from "react-redux";
import actions from "../store/actions";
import Seo from "../components/Seo";
import { useTranslation } from "next-i18next";
import AffixButton from "../components/AffixButton/AffixButton";
import { NameSpaceEnum } from "../types/Namespace";
import { useSetAtom } from "jotai";
import { currentNameSpace } from "../atoms/namespace";

const DebatePage: NextPage<any> = ({
    claim,
    sitekey,
    captcha,
    nameSpace,
    enableCollaborativeEditor,
    enableCopilotChatBot,
    enableEditorAnnotations,
    enableReviewersUpdateReport,
    enableViewReportPreview,
}: InferGetServerSidePropsType<typeof getServerSideProps>): any => {
    const setCurrentNameSpace = useSetAtom(currentNameSpace);
    setCurrentNameSpace(nameSpace);
    const dispatch = useDispatch();
    const { t } = useTranslation();
    dispatch(actions.setSitekey(sitekey));
    dispatch(actions.setCaptchaConfig(captcha));
    dispatch(
        actions.setEditorEnvironment(
            enableCollaborativeEditor,
            enableEditorAnnotations,
            enableCopilotChatBot,
            false,
            enableReviewersUpdateReport,
            enableViewReportPreview
        )
    );

    return (
        <>
            <Seo
                title={claim.title}
                description={t("seo:debateDescription", {
                    title: claim.title,
                })}
            />
            <AffixButton />
            <DebateView claim={claim} />;
        </>
    );
};

export async function getServerSideProps({ query, locale, locales, req }) {
    locale = GetLocale(req, locale, locales);
    query = JSON.parse(query.props);
    return {
        props: {
            ...(await serverSideTranslations(locale)),
            claim: JSON.parse(JSON.stringify(query?.claim)),
            sitekey: query.sitekey,
            captcha: query.captcha,
            nameSpace: query.nameSpace ? query.nameSpace : NameSpaceEnum.Main,
            enableCollaborativeEditor: query?.enableCollaborativeEditor,
            enableCopilotChatBot: query?.enableCopilotChatBot,
            enableEditorAnnotations: query?.enableEditorAnnotations,
            enableViewReportPreview: query?.enableViewReportPreview,
            enableReviewersUpdateReport: query?.enableReviewersUpdateReport,
        },
    };
}

export default DebatePage;
