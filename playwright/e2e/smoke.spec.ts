import path from "node:path";
import { expect, Locator, Page, test } from "@playwright/test";
import { AUTH_FILE } from "../support/auth";
import { claim, ensureSmokeData, personality } from "../support/seed";

// One row per main screen. `ready` is the element that shows the screen
// loaded its content. `fixme` keeps a row for a screen the product breaks.
type Route = {
    name: string;
    path: string;
    auth: boolean;
    ready: (page: Page) => Locator;
    fixme?: string;
};

const heading = (name: string | RegExp) => (page: Page) =>
    page.getByRole("heading", { name, exact: true });
const testId = (id: string) => (page: Page) => page.getByTestId(id);

const personalityPath = `/personality/${personality.slug}`;

// prettier-ignore
const routes: Route[] = [
    { name: "home", path: "/", auth: false, ready: testId("testSeeMorePersonality") },
    { name: "login", path: "/login", auth: false, ready: testId("loginButton") },
    { name: "sign-up", path: "/sign-up", auth: false, ready: testId("nameInputCreateAccount") },
    { name: "personality-list", path: "/personality", auth: false, ready: (page) => page.getByTestId(personality.name).first() },
    { name: "personality", path: personalityPath, auth: false, ready: heading(personality.name) },
    { name: "claim-list", path: "/claim", auth: false, ready: testId("testRepositoryClaimsTab") },
    { name: "claim", path: `${personalityPath}/claim/${claim.slug}`, auth: false, ready: heading(claim.title) },
    {
        name: "verification-request-list",
        path: "/verification-request",
        auth: false,
        ready: heading("Denúncias"),
        fixme:
            "React hydration errors #418 and #423 on every load: the server " +
            "renders a loading state, the first client render the dashboard",
    },
    { name: "sources", path: "/source", auth: false, ready: (page) => page.getByText("Não encontrou o que procurava?") },
    { name: "about", path: "/about", auth: false, ready: heading(/^Democratizando/) },
    { name: "privacy-policy", path: "/privacy-policy", auth: false, ready: heading("Política de Privacidade") },
    { name: "code-of-conduct", path: "/code-of-conduct", auth: false, ready: heading("Código de Conduta") },
    { name: "supportive-materials", path: "/supportive-materials", auth: false, ready: heading("Materiais de Apoio") },
    { name: "kanban", path: "/kanban", auth: true, ready: testId("testDateRangeInput") },
    { name: "profile", path: "/profile", auth: true, ready: testId("submitChangePasswordButton") },
    { name: "admin", path: "/admin", auth: true, ready: heading("Área administrativa") },
    { name: "admin-badges", path: "/admin/badges", auth: true, ready: heading("Área de Insígnias") },
    { name: "admin-namespaces", path: "/admin/name-spaces", auth: true, ready: heading("Área de namespaces") },
];

const SCREENSHOTS = path.resolve(__dirname, "../../screenshots");
const anonymous = { cookies: [], origins: [] };

test.beforeAll(async ({ playwright }, testInfo) => {
    const api = await playwright.request.newContext({
        baseURL: testInfo.project.use.baseURL,
        storageState: AUTH_FILE,
    });
    await ensureSmokeData(api);
    await api.dispose();
});

for (const route of routes) {
    test.describe(route.name, () => {
        test.use({ storageState: route.auth ? AUTH_FILE : anonymous });

        test(`${route.path} loads`, async ({ page, baseURL }) => {
            test.fixme(!!route.fixme, route.fixme);
            const problems: string[] = [];
            page.on("pageerror", (error) =>
                problems.push(`uncaught: ${error.message}`)
            );
            page.on("requestfailed", (request) => {
                if (request.resourceType() === "document") {
                    problems.push(`failed document: ${request.url()}`);
                }
            });
            const app = baseURL!;
            page.on("response", (response) => {
                const url = response.url();
                const failed =
                    response.request().resourceType() === "document"
                        ? url.startsWith(app) && response.status() >= 400
                        : url.startsWith(`${app}/api/`) &&
                          response.status() >= 500;
                if (failed) {
                    problems.push(`${response.status()}: ${url}`);
                }
            });

            const response = await page.goto(route.path);
            expect(response?.status()).toBeLessThan(400);
            await expect(route.ready(page)).toBeVisible();
            await page.screenshot({
                path: path.join(SCREENSHOTS, `${route.name}.png`),
                fullPage: true,
            });
            expect(problems).toEqual([]);
        });
    });
}
