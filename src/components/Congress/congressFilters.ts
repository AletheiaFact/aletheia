import { HOUSES, House } from "../../../server/congress/pipeline/types";
import type { MembersParams } from "../../api/congressApi";

export const MEMBERS_PAGE_SIZE = 24;

export interface CongressFilters {
    q: string;
    house: House | "";
    party: string;
    state: string;
    /** From 1, as shown to the reader. */
    page: number;
}

export const EMPTY_CONGRESS_FILTERS: CongressFilters = {
    q: "",
    house: "",
    party: "",
    state: "",
    page: 1,
};

export type CongressQuery = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined) =>
    (Array.isArray(value) ? value[0] : value) ?? "";

export const parseCongressFilters = (query: CongressQuery): CongressFilters => {
    const page = Number(first(query.page));
    return {
        q: first(query.q),
        house: HOUSES.find((house) => house === first(query.house)) ?? "",
        party: first(query.party),
        state: first(query.state),
        page: Number.isSafeInteger(page) && page > 0 ? page : 1,
    };
};

/** A change of any filter goes back to the first page. */
export const applyCongressFilters = (
    filters: CongressFilters,
    changes: Partial<CongressFilters>
): CongressFilters => ({ ...filters, page: 1, ...changes });

export const hasCongressFilters = ({ q, house, party, state }: CongressFilters) =>
    Boolean(q.trim() || house || party || state);

export const toCongressSearch = (filters: CongressFilters): string => {
    const params = new URLSearchParams();
    const set = (key: string, value: string) => value && params.set(key, value);
    set("q", filters.q.trim());
    set("house", filters.house);
    set("party", filters.party);
    set("state", filters.state);
    set("page", filters.page > 1 ? String(filters.page) : "");
    return params.toString();
};

export const toMembersParams = (filters: CongressFilters): MembersParams => ({
    page: filters.page - 1,
    pageSize: MEMBERS_PAGE_SIZE,
    q: filters.q.trim() || undefined,
    house: filters.house || undefined,
    party: filters.party || undefined,
    state: filters.state || undefined,
});
