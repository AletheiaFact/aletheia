import { useEffect, useState } from "react";
import congressApi from "../../api/congressApi";
import type { CongressMembersResponse } from "../../types/Congress";
import {
    CongressFilters,
    CongressQuery,
    EMPTY_CONGRESS_FILTERS,
    applyCongressFilters,
    parseCongressFilters,
    toCongressSearch,
    toMembersParams,
} from "./congressFilters";

const SEARCH_DEBOUNCE_MS = 400;

const useCongressMembers = (initialQuery: CongressQuery) => {
    const [filters, setFilters] = useState(() =>
        parseCongressFilters(initialQuery)
    );
    // Typed text; copied into the filters once the reader stops typing
    const [searchText, setSearchText] = useState(filters.q);
    const [list, setList] = useState<CongressMembersResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);

    const updateFilters = (changes: Partial<CongressFilters>) =>
        setFilters((previous) => applyCongressFilters(previous, changes));

    const clearFilters = () => {
        setSearchText("");
        setFilters(EMPTY_CONGRESS_FILTERS);
    };

    useEffect(() => {
        if (searchText === filters.q) return;
        const timer = setTimeout(
            () =>
                setFilters((previous) =>
                    applyCongressFilters(previous, { q: searchText })
                ),
            SEARCH_DEBOUNCE_MS
        );
        return () => clearTimeout(timer);
    }, [searchText, filters.q]);

    useEffect(() => {
        const search = toCongressSearch(filters);
        // Without a Next navigation: Nest renders the page, so the Next
        // router does not know the route.
        window.history.replaceState(
            window.history.state,
            "",
            window.location.pathname + (search ? `?${search}` : "")
        );

        // A slow answer to an older filter never replaces a newer one
        let current = true;
        setLoading(true);
        setError(false);
        congressApi
            .getMembers(toMembersParams(filters))
            .then((response) => {
                if (current) setList(response);
            })
            .catch(() => {
                if (current) setError(true);
            })
            .finally(() => {
                if (current) setLoading(false);
            });
        return () => {
            current = false;
        };
    }, [filters]);

    return {
        filters,
        updateFilters,
        clearFilters,
        searchText,
        setSearchText,
        list,
        loading,
        error,
    };
};

export default useCongressMembers;
