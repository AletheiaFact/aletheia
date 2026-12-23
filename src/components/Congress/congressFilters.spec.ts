import {
    EMPTY_CONGRESS_FILTERS,
    applyCongressFilters,
    hasCongressFilters,
    parseCongressFilters,
    toCongressSearch,
    toMembersParams,
} from "./congressFilters";

describe("congress filters", () => {
    it("reads the URL back as it was written", () => {
        const filters = {
            q: "José & cia",
            house: "senado" as const,
            party: "PSD",
            state: "MG",
            page: 3,
        };
        const query = Object.fromEntries(
            new URLSearchParams(toCongressSearch(filters))
        );
        expect(parseCongressFilters(query)).toEqual(filters);
    });

    it("writes nothing for the default view", () => {
        expect(toCongressSearch(EMPTY_CONGRESS_FILTERS)).toBe("");
    });

    it.each(["0", "-2", "1.5", "abc", "1e999"])(
        "falls back to page 1 for page=%s",
        (page) => expect(parseCongressFilters({ page }).page).toBe(1)
    );

    it("ignores an unknown house and takes the first of repeated values", () => {
        const filters = parseCongressFilters({
            house: "lords",
            party: ["PT", "PL"],
        });
        expect(filters.house).toBe("");
        expect(filters.party).toBe("PT");
    });

    it("goes back to page 1 when a filter changes, but not when paging", () => {
        const filters = { ...EMPTY_CONGRESS_FILTERS, page: 5 };
        expect(applyCongressFilters(filters, { party: "PL" }).page).toBe(1);
        expect(applyCongressFilters(filters, { page: 6 }).page).toBe(6);
    });

    it("does not count the page or blank text as a filter", () => {
        expect(
            hasCongressFilters({ ...EMPTY_CONGRESS_FILTERS, q: "  ", page: 2 })
        ).toBe(false);
        expect(
            hasCongressFilters({ ...EMPTY_CONGRESS_FILTERS, state: "SP" })
        ).toBe(true);
    });

    it("asks the API for pages from 0 and leaves empty filters out", () => {
        expect(toMembersParams({ ...EMPTY_CONGRESS_FILTERS, page: 2 })).toEqual({
            page: 1,
            pageSize: 24,
        });
    });
});
