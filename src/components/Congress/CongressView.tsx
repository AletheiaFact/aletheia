import React, { useRef } from "react";
import {
    Box,
    Button,
    Grid,
    Pagination,
    Paper,
    Skeleton,
    Typography,
} from "@mui/material";
import { useTranslation } from "next-i18next";
import colors from "../../styles/colors";
import CongressFilterBar from "./CongressFilterBar";
import CongressMemberCard from "./CongressMemberCard";
import PartyBalanceTable from "./PartyBalanceTable";
import { CongressQuery, hasCongressFilters } from "./congressFilters";
import useCongressMembers from "./useCongressMembers";

const CongressView = ({ initialQuery }: { initialQuery: CongressQuery }) => {
    const { t } = useTranslation();
    const {
        filters,
        updateFilters,
        clearFilters,
        searchText,
        setSearchText,
        list,
        loading,
        error,
    } = useCongressMembers(initialQuery);
    const listTitle = useRef<HTMLHeadingElement>(null);

    const changePage = (page: number) => {
        updateFilters({ page });
        // The next page starts at the top, for eyes and screen readers alike
        listTitle.current?.focus();
        listTitle.current?.scrollIntoView();
    };

    const renderMembers = () => {
        if (loading) {
            return (
                <Grid container spacing={2} aria-hidden>
                    {[0, 1, 2, 3, 4, 5].map((key) => (
                        <Grid item xs={12} sm={6} md={4} key={key}>
                            <Skeleton variant="rounded" height={112} />
                        </Grid>
                    ))}
                </Grid>
            );
        }
        if (error || !list?.data.length) {
            return (
                <Paper
                    variant="outlined"
                    sx={{ p: 4, textAlign: "center" }}
                    data-cy="testCongressEmpty"
                >
                    <Typography role={error ? "alert" : undefined}>
                        {t(error ? "congress:loadError" : "congress:noResults")}
                    </Typography>
                    {hasCongressFilters(filters) && (
                        <Button
                            onClick={clearFilters}
                            sx={{ mt: 2, textTransform: "none" }}
                            data-cy="testCongressClearFilters"
                        >
                            {t("congress:clearFilters")}
                        </Button>
                    )}
                </Paper>
            );
        }
        return (
            <Grid
                container
                component="ul"
                spacing={2}
                sx={{ listStyle: "none", pl: 0, mb: 0 }}
                data-cy="testCongressMembers"
            >
                {list.data.map((member) => (
                    <Grid item component="li" xs={12} sm={6} md={4} key={member._id}>
                        <CongressMemberCard member={member} />
                    </Grid>
                ))}
            </Grid>
        );
    };

    return (
        <Grid container sx={{ mt: 8, mb: 6, justifyContent: "center" }}>
            <Grid item xs={11} lg={9}>
                <Typography variant="h1" fontSize={32}>
                    {t("congress:title")}
                </Typography>
                <Typography sx={{ mt: 1, mb: 4, maxWidth: "75ch" }}>
                    {t("congress:description")}
                </Typography>

                <section aria-labelledby="congress-members-title">
                    <Typography
                        id="congress-members-title"
                        variant="h2"
                        fontSize={24}
                        ref={listTitle}
                        tabIndex={-1}
                        sx={{ mb: 2, outline: "none", scrollMarginTop: "96px" }}
                    >
                        {t("congress:membersTitle")}
                    </Typography>
                    <CongressFilterBar
                        filters={filters}
                        parties={list?.parties ?? []}
                        states={list?.states ?? []}
                        searchText={searchText}
                        onSearchChange={setSearchText}
                        onChange={updateFilters}
                    />
                    <Typography
                        role="status"
                        variant="body2"
                        sx={{ my: 2, minHeight: 20, color: colors.blackSecondary }}
                        data-cy="testCongressTotal"
                    >
                        {!loading &&
                            !error &&
                            list &&
                            t("congress:membersTotal", { count: list.total })}
                    </Typography>
                    {renderMembers()}
                    {!error && list && list.totalPages > 1 && (
                        <Box sx={{ display: "flex", justifyContent: "center", mt: 3 }}>
                            <Pagination
                                page={filters.page}
                                count={list.totalPages}
                                siblingCount={0}
                                onChange={(_, page) => changePage(page)}
                                aria-label={t("congress:pagination")}
                                getItemAriaLabel={(type, page) =>
                                    t(`congress:paginationItem.${type}`, { page })
                                }
                                data-cy="testCongressPagination"
                            />
                        </Box>
                    )}
                </section>

                <Box sx={{ mt: 8 }}>
                    <PartyBalanceTable />
                </Box>
            </Grid>
        </Grid>
    );
};

export default CongressView;
