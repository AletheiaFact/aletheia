import React, { useEffect, useState } from "react";
import {
    Paper,
    Skeleton,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    Typography,
} from "@mui/material";
import { useTranslation } from "next-i18next";
import congressApi from "../../api/congressApi";
import colors from "../../styles/colors";
import type { CongressStats } from "../../types/Congress";
import { formatGap, formatShare, formatSittingDate } from "./congressFormat";

const CountAndShare = ({ count, share }: { count: number; share: number }) => {
    const { i18n } = useTranslation();
    return (
        <TableCell align="right">
            {formatShare(share, i18n.language)}
            <Typography
                component="span"
                sx={{
                    display: "block",
                    fontSize: "inherit",
                    color: colors.blackSecondary,
                }}
            >
                {count.toLocaleString(i18n.language)}
            </Typography>
        </TableCell>
    );
};

const PartyBalanceTable = () => {
    const { t, i18n } = useTranslation();
    const [stats, setStats] = useState<CongressStats | null>(null);
    const [error, setError] = useState(false);

    useEffect(() => {
        congressApi
            .getStats()
            .then(setStats)
            .catch(() => setError(true));
    }, []);

    const renderContent = () => {
        if (error) {
            return (
                <Typography role="alert">{t("congress:loadError")}</Typography>
            );
        }
        if (!stats) {
            return <Skeleton variant="rounded" height={320} />;
        }
        if (!stats.rows.length) {
            return (
                <Typography data-cy="testCongressBalanceEmpty">
                    {t("congress:balanceEmpty")}
                </Typography>
            );
        }
        return (
            <>
                {stats.from && stats.to && (
                    <Typography
                        sx={{ mb: 2, fontWeight: 700 }}
                        data-cy="testCongressPeriod"
                    >
                        {t("congress:period", {
                            from: formatSittingDate(stats.from, i18n.language),
                            to: formatSittingDate(stats.to, i18n.language),
                        })}
                    </Typography>
                )}
                <TableContainer component={Paper} variant="outlined">
                    <Table
                        size="small"
                        aria-labelledby="congress-balance-title"
                        data-cy="testCongressBalanceTable"
                        sx={{
                            "& th, & td": {
                                // All four columns fit a 360px phone
                                px: { xs: 0.75, sm: 2 },
                                fontSize: { xs: 12, sm: 14 },
                                fontVariantNumeric: "tabular-nums",
                            },
                            "& thead th": {
                                fontWeight: 700,
                                verticalAlign: "bottom",
                                lineHeight: 1.3,
                            },
                        }}
                    >
                        <TableHead>
                            <TableRow>
                                <TableCell>{t("congress:party")}</TableCell>
                                <TableCell align="right">
                                    {t("congress:speechShare")}
                                </TableCell>
                                <TableCell align="right">
                                    {t("congress:selectedShare")}
                                </TableCell>
                                <TableCell align="right">
                                    {t("congress:gap")}
                                </TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {stats.rows.map((row) => (
                                <TableRow key={row.party}>
                                    <TableCell component="th" scope="row">
                                        {row.party || t("congress:noParty")}
                                    </TableCell>
                                    <CountAndShare
                                        count={row.speeches}
                                        share={row.speechShare}
                                    />
                                    <CountAndShare
                                        count={row.selected}
                                        share={row.selectedShare}
                                    />
                                    <TableCell align="right">
                                        {formatGap(row.gap, i18n.language)}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </TableContainer>
                <Typography
                    variant="body2"
                    sx={{ mt: 1, color: colors.blackSecondary }}
                >
                    {t("congress:balanceNote")}
                </Typography>
            </>
        );
    };

    return (
        <section aria-labelledby="congress-balance-title">
            <Typography
                id="congress-balance-title"
                variant="h2"
                fontSize={24}
                sx={{ mb: 1 }}
            >
                {t("congress:balanceTitle")}
            </Typography>
            <Typography
                sx={{ mb: 2, maxWidth: "75ch" }}
                data-cy="testCongressSelectionRule"
            >
                {t("congress:selectionRule")}
            </Typography>
            {renderContent()}
        </section>
    );
};

export default PartyBalanceTable;
