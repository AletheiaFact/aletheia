import React, { useCallback, useEffect, useState } from "react";
import { Box, Grid, Typography } from "@mui/material";
import { useTranslation } from "next-i18next";
import congressApi from "../../api/congressApi";
import colors from "../../styles/colors";
import type { CongressCheck, CongressMember } from "../../types/Congress";
import AletheiaButton, { ButtonType } from "../AletheiaButton";
import CongressCheckItem from "./CongressCheckItem";

const PAGE_SIZE = 10;

/**
 * What a member of Congress said in plenary and was checked. Shows counts
 * and the checks themselves, never a score, rate or ranking of the person.
 * Renders nothing for anyone who is not a member.
 */
const CongressSection = ({ personalityId }: { personalityId: string }) => {
    const { t, i18n } = useTranslation();
    const [member, setMember] = useState<CongressMember | null>(null);
    const [checks, setChecks] = useState<CongressCheck[]>([]);
    const [page, setPage] = useState(0);
    const [totalPages, setTotalPages] = useState(0);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState(false);

    const fetchPage = useCallback(
        (nextPage: number) =>
            congressApi.getByPersonality(personalityId, {
                page: nextPage,
                pageSize: PAGE_SIZE,
            }),
        [personalityId]
    );

    useEffect(() => {
        let current = true;
        setMember(null);
        fetchPage(0)
            .then((response) => {
                if (!current) return;
                setMember(response.member);
                setChecks(response.checks.data);
                setTotalPages(response.checks.totalPages);
                setPage(0);
            })
            // Whether this person is a member is unknown, so say nothing
            .catch(() => undefined);
        return () => {
            current = false;
        };
    }, [fetchPage]);

    const loadMore = async () => {
        setLoadingMore(true);
        setError(false);
        try {
            const response = await fetchPage(page + 1);
            setChecks((previous) => [...previous, ...response.checks.data]);
            setTotalPages(response.checks.totalPages);
            setPage(page + 1);
        } catch {
            setError(true);
        } finally {
            setLoadingMore(false);
        }
    };

    if (!member) {
        return null;
    }

    const facts = [
        ["house", t(`congress:houses.${member.house}`)],
        ["partyState", `${member.party}-${member.state}`],
        ["status", t(member.inOffice ? "congress:inOffice" : "congress:notInOffice")],
        ["speechesProcessed", member.speechCount.toLocaleString(i18n.language)],
        ["statementsChecked", member.checkedCount.toLocaleString(i18n.language)],
    ];

    return (
        <Grid container justifyContent="center" sx={{ mt: 4 }}>
            <Grid
                item
                xs={11}
                lg={9}
                component="section"
                aria-labelledby="congress-section-title"
                data-cy="testCongressSection"
            >
                <Typography
                    id="congress-section-title"
                    variant="h2"
                    fontSize={24}
                >
                    {t("congress:sectionTitle")}
                </Typography>
                <Box
                    component="dl"
                    sx={{
                        display: "grid",
                        gridTemplateColumns: {
                            xs: "1fr 1fr",
                            md: "repeat(5, auto)",
                        },
                        gap: 2,
                        my: 2,
                    }}
                >
                    {facts.map(([key, value]) => (
                        <div key={key} data-cy={`testCongressFact-${key}`}>
                            <Typography
                                component="dt"
                                variant="body2"
                                sx={{ color: colors.blackSecondary }}
                            >
                                {t(`congress:${key}`)}
                            </Typography>
                            <Typography
                                component="dd"
                                sx={{ m: 0, fontWeight: 700 }}
                            >
                                {value}
                            </Typography>
                        </div>
                    ))}
                </Box>

                {checks.length === 0 ? (
                    <Box
                        sx={{ p: 3, backgroundColor: colors.lightQuartiary }}
                        data-cy="testCongressNoChecks"
                    >
                        <Typography sx={{ fontWeight: 700 }}>
                            {t("congress:noChecks")}
                        </Typography>
                        <Typography sx={{ mt: 0.5 }}>
                            {t("congress:noChecksNote")}
                        </Typography>
                    </Box>
                ) : (
                    <>
                        <Typography
                            variant="body2"
                            sx={{ mb: 2, color: colors.blackSecondary }}
                        >
                            {t("congress:checksNote")}
                        </Typography>
                        <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0 }}>
                            {checks.map((check) => (
                                <CongressCheckItem
                                    key={check.data_hash}
                                    check={check}
                                />
                            ))}
                        </Box>
                        {error && (
                            <Typography role="alert">
                                {t("congress:loadError")}
                            </Typography>
                        )}
                        {page + 1 < totalPages && (
                            <Box sx={{ display: "flex", justifyContent: "center" }}>
                                <AletheiaButton
                                    type={ButtonType.whiteOutline}
                                    onClick={loadMore}
                                    loading={loadingMore}
                                    data-cy="testCongressLoadMore"
                                >
                                    {t("congress:loadMore")}
                                </AletheiaButton>
                            </Box>
                        )}
                    </>
                )}
            </Grid>
        </Grid>
    );
};

export default CongressSection;
