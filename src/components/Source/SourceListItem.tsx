import React, { useMemo } from "react";
import { Grid, Typography } from "@mui/material";
import CardBase from "../CardBase";
import AletheiaButton from "../AletheiaButton";
import { useTranslation } from "next-i18next";
import SourceListItemStyled from "./SourceListItem.style";
import ReviewClassification from "../ClaimReview/ReviewClassification";
import { isSafeLinkUrl } from "../../utils/ValidateUrl";
const DOMAIN_PROTOCOL_REGEX = /^(https?:\/\/)?(www\.)?/;

const SourceListItem = ({ source }) => {
    const { t } = useTranslation();

    const title = useMemo(() => {
        const domainWithoutProtocol = source.href.replace(
            DOMAIN_PROTOCOL_REGEX,
            ""
        );
        const domainParts = domainWithoutProtocol.split(".");
        return domainParts[0].charAt(0).toUpperCase() + domainParts[0].slice(1);
    }, [source.href]);

    return (
        <CardBase style={{ padding: "32px" }}>
            <SourceListItemStyled
                container
                item
                xs={12}
                classification={source.props.classification}
            >
                <h4 className="title">{title}</h4>

                <Typography
                    variant="body1"
                    sx={{
                        display: "-webkit-box",
                        overflow: "hidden",
                        WebkitBoxOrient: "vertical",
                        WebkitLineClamp: 4,
                        textOverflow: "ellipsis",
                        width: "100%",
                    }}
                >
                    <cite style={{ fontStyle: "normal" }}>
                        <p className="summary">{source.props.summary}</p>
                    </cite>
                </Typography>

                <Grid item className="footer">
                    <ReviewClassification
                        label={t("sources:sourceReview")}
                        classification={source.props.classification}
                        methodology={source.props.classificationMethodology}
                    />
                    <AletheiaButton
                        href={
                            isSafeLinkUrl(source.href) ? source.href : undefined
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                            width: "fit-content",
                            textAlign: "center",
                            justifyContent: "center",
                            padding: "8px 16px",
                        }}
                    >
                        {t("sources:sourceCardButton")}
                    </AletheiaButton>
                </Grid>
            </SourceListItemStyled>
        </CardBase>
    );
};

export default SourceListItem;
