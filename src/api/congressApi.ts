import type {
    CongressMembersResponse,
    CongressStats,
    MemberChecksResponse,
} from "../types/Congress";
import { createApiInstance } from "./apiFactory";

const request = createApiInstance("/api/congress");

export interface MembersParams {
    /** From 0. */
    page: number;
    pageSize: number;
    q?: string;
    house?: string;
    party?: string;
    state?: string;
}

const getMembers = (params: MembersParams): Promise<CongressMembersResponse> =>
    request.get("/members", { params }).then((response) => response.data);

const getByPersonality = (
    personalityId: string,
    params: { page: number; pageSize: number }
): Promise<MemberChecksResponse> =>
    request
        .get(`/members/by-personality/${personalityId}`, { params })
        .then((response) => response.data);

const getStats = (): Promise<CongressStats> =>
    request.get("/stats").then((response) => response.data);

const congressApi = { getMembers, getByPersonality, getStats };
export default congressApi;
