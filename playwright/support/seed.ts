import { APIRequestContext, expect } from "@playwright/test";

// The CI seed only creates the Ory user, so the smoke spec creates the one
// personality and claim its pages need, through the same API the UI calls.
// Safe to run again: it reuses what an earlier run created.
export const personality = {
    name: "Oprah Winfrey",
    slug: "oprah-winfrey",
    wikidata: "Q55800",
};
export const claim = {
    title: "Playwright smoke claim",
    slug: "playwright-smoke-claim",
};

type Personality = { _id: string; slug: string };

// No `name` filter: the server resolves names through Wikidata, which the CI
// stack does not run, so it would find nothing.
const findPersonality = async (api: APIRequestContext) => {
    const response = await api.get("/api/personality", {
        params: { language: "pt", page: 0, pageSize: 100, order: "asc" },
    });
    expect(response.status()).toBe(200);
    const { personalities }: { personalities: Personality[] } =
        await response.json();
    return personalities.find(({ slug }) => slug === personality.slug);
};

const createPersonality = async (
    api: APIRequestContext
): Promise<Personality> => {
    const response = await api.post("/api/personality", {
        data: {
            name: personality.name,
            description: "American talk show host",
            wikidata: personality.wikidata,
        },
    });
    expect(response.status()).toBe(201);
    return response.json();
};

export async function ensureSmokeData(api: APIRequestContext) {
    const found =
        (await findPersonality(api)) ?? (await createPersonality(api));

    const created = await api.post("/api/claim", {
        data: {
            title: claim.title,
            date: new Date().toISOString(),
            contentModel: "Speech",
            content: "A sentence for the screen smoke test.",
            sources: ["https://aletheiafact.org"],
            personalities: [found._id],
            // CI validates against Google's reCAPTCHA test key, which accepts
            // any token.
            recaptcha: "playwright",
            nameSpace: "main",
        },
    });
    // 409: an earlier run already created it.
    expect([201, 409]).toContain(created.status());
}
