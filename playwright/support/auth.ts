import { expect, Page } from "@playwright/test";

// Gitignored. Holds the session cookie, so it is never uploaded.
export const AUTH_FILE = "playwright/.auth/user.json";

// The Ory user seeded by config.seed.test.ci.yaml.
export const user = {
    email: "test-cypress@aletheiafact.org",
    password: process.env.CI_ORY_USER_PASSWORD ?? "",
};

export async function goToLoginPage(page: Page) {
    await page.goto("/");
    await expect(page).toHaveTitle(/AletheiaFact\.org/);
    await page.getByTestId("testMyAccountItem").click();
    await page.getByTestId("testLoginItem").click();
    await expect(page).toHaveURL(/login/);
}

// The HTML report records every typed value, even in passing tests. So the
// form gets a placeholder, and the password is put in the request to Ory.
export async function submitLoginForm(
    page: Page,
    email: string,
    password: string
) {
    await page.route(/\/api\/\.ory\/self-service\/login\?/, (route) =>
        route.request().method() === "POST"
            ? route.continue({
                  postData: JSON.stringify({
                      ...route.request().postDataJSON(),
                      password,
                  }),
              })
            : route.continue()
    );
    await page.getByTestId("emailFormLogin").fill(email);
    await page
        .getByTestId("passwordFormLogin")
        .locator("input")
        .fill("placeholder");
    await page.getByTestId("loginButton").click();
}

// Logs in through the UI, like the Cypress `login` command, and closes the
// first-login tutorial (it sets the tutorial_shown cookie).
export async function login(page: Page) {
    if (!user.password) {
        throw new Error("CI_ORY_USER_PASSWORD is not set");
    }
    await goToLoginPage(page);
    const session = page.waitForResponse(
        (response) =>
            response.url().includes("/api/.ory/sessions/whoami") &&
            response.ok()
    );
    await submitLoginForm(page, user.email, user.password);
    await session;
    await page.goto("/");
    await page.getByTestId("testButtonTutorialOk").click();
}
