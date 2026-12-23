import React from "react";
import { Box, InputAdornment, TextField } from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import { useTranslation } from "next-i18next";
import { HOUSES } from "../../../server/congress/pipeline/types";
import colors from "../../styles/colors";
import { CongressFilters } from "./congressFilters";

interface CongressFilterBarProps {
    filters: CongressFilters;
    parties: string[];
    states: string[];
    searchText: string;
    onSearchChange: (text: string) => void;
    onChange: (changes: Partial<CongressFilters>) => void;
}

interface FilterSelectProps {
    label: string;
    allLabel: string;
    value: string;
    options: { value: string; label: string }[];
    onChange: (value: string) => void;
    dataCy: string;
}

const FilterSelect = ({
    label,
    allLabel,
    value,
    options,
    onChange,
    dataCy,
}: FilterSelectProps) => (
    <TextField
        select
        size="small"
        id={dataCy}
        label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        SelectProps={{ native: true }}
        InputLabelProps={{ shrink: true }}
        data-cy={dataCy}
        sx={{ backgroundColor: colors.white, minWidth: 0 }}
    >
        <option value="">{allLabel}</option>
        {/* A value from a shared link stays visible until the list loads */}
        {value && !options.some((option) => option.value === value) && (
            <option value={value}>{value}</option>
        )}
        {options.map((option) => (
            <option key={option.value} value={option.value}>
                {option.label}
            </option>
        ))}
    </TextField>
);

const toOptions = (values: string[]) =>
    values.map((value) => ({ value, label: value }));

const CongressFilterBar = ({
    filters,
    parties,
    states,
    searchText,
    onSearchChange,
    onChange,
}: CongressFilterBarProps) => {
    const { t } = useTranslation();

    return (
        <Box
            role="search"
            aria-label={t("congress:searchLabel")}
            sx={{
                display: "grid",
                gap: 2,
                gridTemplateColumns: {
                    xs: "1fr 1fr",
                    md: "2fr 1.4fr 1fr 1fr",
                },
                "& > :first-of-type, & > :nth-of-type(2)": {
                    gridColumn: { xs: "1 / -1", md: "auto" },
                },
            }}
        >
            <TextField
                size="small"
                id="congress-search"
                label={t("congress:searchLabel")}
                value={searchText}
                onChange={(event) => onSearchChange(event.target.value)}
                inputProps={{ maxLength: 100 }}
                InputLabelProps={{ shrink: true }}
                InputProps={{
                    startAdornment: (
                        <InputAdornment position="start">
                            <SearchIcon fontSize="small" />
                        </InputAdornment>
                    ),
                }}
                data-cy="testCongressSearch"
                sx={{ backgroundColor: colors.white }}
            />
            <FilterSelect
                label={t("congress:house")}
                allLabel={t("congress:allHouses")}
                value={filters.house}
                options={HOUSES.map((house) => ({
                    value: house,
                    label: t(`congress:houses.${house}`),
                }))}
                onChange={(value) =>
                    onChange({
                        house: HOUSES.find((house) => house === value) ?? "",
                    })
                }
                dataCy="testCongressHouseFilter"
            />
            <FilterSelect
                label={t("congress:party")}
                allLabel={t("congress:allParties")}
                value={filters.party}
                options={toOptions(parties)}
                onChange={(party) => onChange({ party })}
                dataCy="testCongressPartyFilter"
            />
            <FilterSelect
                label={t("congress:state")}
                allLabel={t("congress:allStates")}
                value={filters.state}
                options={toOptions(states)}
                onChange={(state) => onChange({ state })}
                dataCy="testCongressStateFilter"
            />
        </Box>
    );
};

export default CongressFilterBar;
