import { ActionTypes } from "../store/types";
import { MessageManager } from "../components/Messages";
import { PersonalityWithWikidata } from "../types/PersonalityWithWikidata";
import { createApiInstance } from "./apiFactory";
import type { TranslationFn } from "../types/ApiResponse";

export interface ResolveUnmatchedResponse {
    unmatchedPersonalities: { name: string; wikidataCandidate?: string }[];
    identifiedData: string[];
}
interface SearchOptions {
    searchText?: string;
    page?: number;
    pageSize?: number;
    order?: string;
    topics?: any;
    filtersUsed?: any;
    startDate?: string;
    endDate?: string;
    severity?: string;
    noCache?: boolean;
    sourceChannel?: string;
    status?: any;
    impactArea?: any;
}

const request = createApiInstance("/api/verification-request");

const createVerificationRequest = (t, verificationRequest: any = {}) => {
    return request
        .post("/", verificationRequest)
        .then((response) => {
            MessageManager.showMessage(
                "success",
                t("verificationRequest:verificationRequestCreateSuccess")
            );
            return response.data;
        })
        .catch((err) => {
            console.error(err);
            MessageManager.showMessage(
                "error",
                t("verificationRequest:verificationRequestCreateError")
            );
        });
};

const get = (options: SearchOptions, dispatch = null) => {
    const params: any = {
        contentFilters: options.filtersUsed || [],
        page: options.page ? options.page - 1 : 0,
        order: options.order || "desc",
        pageSize: options.pageSize ? options.pageSize : 10,
        topics: options.topics || [],
        startDate: options.startDate || undefined,
        endDate: options.endDate || undefined,
        severity: options.severity || "all",
        sourceChannel: options.sourceChannel || "all",
        status: options.status || [],
        impactArea: options.impactArea || [],
    };

    const config: any = { params };
    if (options.noCache) {
        config.headers = {
            "Cache-Control": "no-cache",
        };
    }

    return request
        .get(`/`, config)
        .then((response) => {
            const {
                verificationRequests,
                totalPages,
                totalVerificationRequests,
            } = response.data;

            if (!dispatch) {
                return {
                    data: verificationRequests,
                    total: totalVerificationRequests,
                    totalPages,
                };
            }

            dispatch({
                type: ActionTypes.SEARCH_RESULTS,
                results: verificationRequests,
            });
            dispatch({
                type: ActionTypes.SET_TOTAL_RESULTS,
                results: totalVerificationRequests,
            });
            dispatch({
                type: ActionTypes.SET_TOTAL_PAGES,
                totalPages,
            });
        })
        .catch((err) => {
            console.log(err);
        });
};

const getVerificationRequests = (params) => {
    return request
        .get(`/search`, { params })
        .then((response) => {
            return response?.data;
        })
        .catch((e) => {
            console.error("error while getting verification requests", e);
        });
};

const getById = (id, _t = null, params = {}) => {
    return request
        .get(`/${id}`, { params })
        .then((response) => {
            return response.data;
        })
        .catch((e) => {
            console.error("error while getting verification request", e);
        });
};

const updateVerificationRequest = (id, params, t, operationType = "update") => {
    const messages = {
        update: {
            success: "verificationRequest:editVerificationRequestSuccess",
            error: "verificationRequest:editVerificationRequestError",
        },
        updateGroup: {
            success: "verificationRequest:addVerificationRequestSuccess",
            error: "verificationRequest:addVerificationRequestError",
        },
    };

    return request
        .put(`/${id}`, params)
        .then((response) => {
            MessageManager.showMessage(
                "success",
                t(messages[operationType].success)
            );
            return response.data;
        })
        .catch((e) => {
            MessageManager.showMessage(
                "error",
                t(messages[operationType].error)
            );
            console.error("error while updating verification request", e);
        });
};

const updateVerificationRequestWithTopics = (topics, data_hash, t) => {
    return request
        .put(`/${data_hash}/topics`, topics)
        .then((response) => {
            MessageManager.showMessage(
                "success",
                t("verificationRequest:addVerificationRequestSuccess")
            );
            return response.data;
        })
        .catch((e) => {
            MessageManager.showMessage(
                "error",
                t("verificationRequest:addVerificationRequestError")
            );
            console.error("error while updating verification request", e);
        });
};

const removeVerificationRequestFromGroup = (id, params, t) => {
    return request
        .put(`/${id}/group`, params)
        .then((response) => {
            MessageManager.showMessage(
                "success",
                t("verificationRequest:removeVerificationRequestSuccess")
            );
            return response.data;
        })
        .catch((e) => {
            MessageManager.showMessage(
                "error",
                t("verificationRequest:removeVerificationRequestError")
            );
            console.error("error while removing verification request", e);
        });
};

const deleteVerificationRequestTopic = (topics, data_hash, t) => {
    return request
        .put(`/${data_hash}/topics`, topics)
        .then((response) => {
            MessageManager.showMessage("success", t("topics:deleteTopics"));
            return response.data;
        })
        .catch((err) => {
            MessageManager.showMessage("error", t("topics:deleteTopicsError"));
            throw err;
        });
};

const getVerificationRequestStats = () => {
    return request
        .get(`/stats`)
        .then((response) => {
            return response.data;
        })
        .catch((e) => {
            console.error("error while getting verification request stats", e);
            throw e;
        });
};

/**
 * Fetch personalities associated with a verification request, enriched with Wikidata information
 * @param verificationRequestId - The verification request ID
 * @param language - Language code for Wikidata labels (default: 'en')
 * @param noCache - Skip the browser cache (the route sends max-age=60), for a reload after a change
 * @returns Promise resolving to array of personalities with Wikidata avatar and metadata
 */
const getPersonalitiesWithWikidata = (
    verificationRequestId: string,
    language: string = "en",
    noCache: boolean = false
): Promise<PersonalityWithWikidata[]> => {
    return request
        .get(`/${verificationRequestId}/personalities`, {
            params: { language },
            ...(noCache && { headers: { "Cache-Control": "no-cache" } }),
        })
        .then((response) => response.data)
        .catch((err) => {
            console.error("error while getting personalities", err);
            return [];
        });
};

const resolveUnmatchedPersonality = (
    id: string,
    body:
        | { action: "link"; name: string; personalityId: string }
        | { action: "dismiss"; name: string },
    t: TranslationFn
): Promise<ResolveUnmatchedResponse> =>
    request
        .put(`/${encodeURIComponent(id)}/personalities`, body)
        .then((response) => {
            MessageManager.showMessage(
                "success",
                t(
                    body.action === "link"
                        ? "verificationRequest:unmatchedLinked"
                        : "verificationRequest:unmatchedDismissed"
                )
            );
            return response.data;
        })
        .catch((err) => {
            MessageManager.showMessage(
                "error",
                t("verificationRequest:unmatchedError")
            );
            throw err;
        });

const verificationRequestApi = {
    createVerificationRequest,
    get,
    getVerificationRequests,
    getById,
    updateVerificationRequest,
    updateVerificationRequestWithTopics,
    removeVerificationRequestFromGroup,
    deleteVerificationRequestTopic,
    getVerificationRequestStats,
    getPersonalitiesWithWikidata,
    resolveUnmatchedPersonality,
};

export default verificationRequestApi;
