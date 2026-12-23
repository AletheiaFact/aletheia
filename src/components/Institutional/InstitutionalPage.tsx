import { Typography } from "@mui/material";
import { Trans, useTranslation } from "next-i18next";
import React from "react";
import styled from "styled-components";
import { InstitutionalPageId } from "../../../lib/institutional-pages";
import colors from "../../styles/colors";
import ClassificationScale from "./ClassificationScale";
import ContactEmail from "./ContactEmail";
import ToBePublished from "./ToBePublished";
import {
    Donate,
    FundingByYear,
    Governance,
    LegalIdentity,
} from "./TransparencyWidgets";
import {
    InstitutionalBlock,
    InstitutionalWidgetId,
    institutionalContent,
    splitPending,
} from "./institutionalContent";

const InstitutionalPageStyle = styled.div`
    color: ${colors.primary};
    max-width: 860px;
    margin: 0 auto;
    padding: 20px;
    font-size: 1rem;
    line-height: 1.6;

    h1 {
        font-size: 40px;
        font-family: serif;
        font-weight: 600;
        text-align: center;
        padding: 10px 0;
    }

    h2 {
        font-size: 25px;
        font-family: serif;
        font-weight: 600;
        margin: 32px 0 12px;
    }

    p,
    ul,
    dl,
    table {
        margin: 0 0 16px;
    }

    a:not(.MuiButton-root) {
        color: ${colors.lightPrimary};
        text-decoration: underline;
    }

    .institutional-lead {
        font-size: 1.125rem;
        text-align: center;
    }

    .institutional-pending {
        background: ${colors.warning};
        border-radius: 4px;
        padding: 2px 6px;
        font-style: italic;
    }

    .institutional-facts dt {
        font-weight: 600;
        margin-top: 12px;
    }

    .institutional-facts dd {
        margin: 0;
    }

    .institutional-table {
        width: 100%;
        border-collapse: collapse;
    }

    .institutional-table caption {
        font-weight: 600;
        text-align: left;
        padding-bottom: 8px;
    }

    .institutional-table th,
    .institutional-table td {
        border-bottom: 1px solid ${colors.neutralTertiary};
        padding: 8px;
        text-align: left;
        font-weight: 400;
    }

    .institutional-table thead th,
    .institutional-table tfoot th,
    .institutional-table tfoot td {
        font-weight: 600;
    }

    .institutional-contact,
    .institutional-donate {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 16px;
    }
`;

const widgets: Record<InstitutionalWidgetId, React.ReactNode> = {
    classificationScale: <ClassificationScale />,
    contactEmail: <ContactEmail />,
    correctionRequest: <ContactEmail request="correctionsPolicy" />,
    legalIdentity: <LegalIdentity />,
    governance: <Governance />,
    fundingByYear: <FundingByYear />,
    donate: <Donate />,
};

const PendingText = ({ text }: { text: string }) => (
    <>
        {splitPending(text).map((segment, index) =>
            segment.type === "pending" ? (
                <ToBePublished key={index} what={segment.what} />
            ) : (
                <React.Fragment key={index}>{segment.text}</React.Fragment>
            )
        )}
    </>
);

const Block = ({
    block,
    namespace,
}: {
    block: InstitutionalBlock;
    namespace: string;
}) => {
    const { t } = useTranslation();
    if (block.type === "widget") {
        return <>{widgets[block.widget]}</>;
    }
    if (block.type === "list") {
        return (
            <ul>
                {block.keys.map((key) => (
                    <li key={key}>
                        <PendingText text={t(`${namespace}:${key}`)} />
                    </li>
                ))}
            </ul>
        );
    }
    if (block.links) {
        return (
            <p>
                <Trans
                    i18nKey={`${namespace}:${block.key}`}
                    components={block.links.map((href) => {
                        const external = href.startsWith("http");
                        return (
                            // Trans fills in the link text from the locale string
                            <a
                                key={href}
                                href={href}
                                target={external ? "_blank" : undefined}
                                rel={external ? "noreferrer" : undefined}
                            />
                        );
                    })}
                />
            </p>
        );
    }
    return (
        <p>
            <PendingText text={t(`${namespace}:${block.key}`)} />
        </p>
    );
};

/**
 * A public page about the organisation. Its structure comes from
 * institutionalContent.ts and its text from the page's locale namespace.
 */
const InstitutionalPage = ({ page }: { page: InstitutionalPageId }) => {
    const { t } = useTranslation();
    const { namespace, sections } = institutionalContent[page];

    return (
        <InstitutionalPageStyle data-cy={`testInstitutionalPage-${page}`}>
            <Typography variant="h1">{t(`${namespace}:title`)}</Typography>
            <p className="institutional-lead">{t(`${namespace}:lead`)}</p>
            {sections.map(({ id, blocks }) => (
                <section key={id} id={id}>
                    <Typography variant="h2">
                        {t(`${namespace}:${id}.title`)}
                    </Typography>
                    {blocks.map((block, index) => (
                        <Block
                            key={index}
                            block={block}
                            namespace={namespace}
                        />
                    ))}
                </section>
            ))}
        </InstitutionalPageStyle>
    );
};

export default InstitutionalPage;
