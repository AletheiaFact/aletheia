import React from "react";
import { Box, Link, Typography } from "@mui/material";
import { useTranslation } from "next-i18next";
import reviewColors from "../../constants/reviewColors";
import colors from "../../styles/colors";
import type { CongressCheck } from "../../types/Congress";
import ReviewClassification from "../ClaimReview/ReviewClassification";
import { formatSittingDate } from "./congressFormat";

const CongressCheckItem = ({ check }: { check: CongressCheck }) => {
    const { t, i18n } = useTranslation();

    return (
        <Box
            component="li"
            sx={{
                py: 2.5,
                borderTop: `1px solid ${colors.lightQuintary}`,
            }}
            data-cy="testCongressCheck"
        >
            <Box
                component="blockquote"
                sx={{
                    m: 0,
                    pl: 2,
                    borderLeft: `4px solid ${
                        reviewColors[check.classification] ?? colors.neutralTertiary
                    }`,
                }}
            >
                <Typography sx={{ fontSize: 18, overflowWrap: "anywhere" }}>
                    {`"${check.sentence}"`}
                </Typography>
            </Box>
            <Box sx={{ mt: 1.5 }}>
                <ReviewClassification
                    classification={check.classification}
                    methodology={check.methodology}
                />
            </Box>
            <Typography
                variant="body2"
                sx={{ mt: 1, color: colors.blackSecondary }}
            >
                {t("congress:saidOn", {
                    date: formatSittingDate(check.date, i18n.language),
                    party: check.party,
                    state: check.state,
                })}
            </Typography>
            <Box
                sx={{ mt: 1, display: "flex", flexWrap: "wrap", columnGap: 3, rowGap: 1 }}
            >
                <Link
                    href={check.reportHref}
                    sx={{ color: colors.primary }}
                    data-cy="testCongressCheckReport"
                >
                    {t("congress:openReport")}
                </Link>
                <Link
                    href={check.speechUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    sx={{ color: colors.primary }}
                    data-cy="testCongressCheckSpeech"
                >
                    {t("congress:openSpeech")}
                </Link>
            </Box>
        </Box>
    );
};

export default CongressCheckItem;
