import axios from "axios";

/** Plain GET with retries; the open-data hosts answer 429/5xx under load. */
export type Fetcher = (
    url: string,
    options?: { accept?: string; params?: Record<string, string | number> }
) => Promise<unknown>;

export class NotFoundUpstream extends Error {}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function createFetcher({
    attempts = 5,
    baseDelayMs = 1000,
    timeoutMs = 60000,
} = {}): Fetcher {
    return async (url, { accept = "application/json", params } = {}) => {
        for (let attempt = 1; ; attempt++) {
            const response = await axios
                .get(url, {
                    params,
                    timeout: timeoutMs,
                    headers: {
                        Accept: accept,
                        "User-Agent":
                            "AletheiaCongress/1.0 (https://github.com/AletheiaFact/aletheia)",
                    },
                    responseType: accept.includes("json") ? "json" : "text",
                    validateStatus: () => true,
                })
                .catch((error: Error) => ({
                    status: 0,
                    data: error.message,
                    headers: {} as Record<string, string>,
                }));
            if (response.status === 200) return response.data;
            if (response.status === 404) throw new NotFoundUpstream(url);
            const retryable =
                response.status === 0 ||
                response.status === 429 ||
                response.status >= 500;
            if (!retryable || attempt >= attempts) {
                throw new Error(`GET ${url} failed with ${response.status}`);
            }
            const asked = Number(response.headers?.["retry-after"]) * 1000;
            await wait(asked > 0 ? Math.min(asked, 60000) : baseDelayMs * 2 ** (attempt - 1));
        }
    };
}

/** Runs `task` over `items` with at most `limit` in flight, keeping order. */
export async function mapLimit<T, R>(
    items: T[],
    limit: number,
    task: (item: T, index: number) => Promise<R>
): Promise<R[]> {
    const results: R[] = new Array(items.length);
    let next = 0;
    await Promise.all(
        Array.from({ length: Math.min(limit, items.length) }, async () => {
            while (next < items.length) {
                const index = next++;
                results[index] = await task(items[index], index);
            }
        })
    );
    return results;
}
