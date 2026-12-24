// Feature: auth (features/auth.md). Wrong password, login, logout.
export default async ({ page, expect, step, shot, field, login, logout, users }) => {
    await step("Anonymous visitor sees the login item in the user menu", async () => {
        await page.goto("/");
        await expect(page).toHaveTitle(/AletheiaFact\.org/);
        await page.getByTestId("testMyAccountItem").click();
        await expect(page.getByTestId("testLoginItem")).toBeVisible();
    });
    await shot("anonymous-menu", { fullPage: false });

    await step("Wrong password shows the login error and keeps the user out", async () => {
        await page.getByTestId("testLoginItem").click();
        await expect(page).toHaveURL(/\/login/, { timeout: 120_000 });
        await page.getByTestId("emailFormLogin").fill(users.admin.email);
        await field("passwordFormLogin").fill("wrong-password-123");
        const [attempt] = await Promise.all([
            page.waitForResponse(
                (r) => r.url().includes("/api/.ory/self-service/login") && r.request().method() === "POST"
            ),
            page.getByTestId("loginButton").click(),
        ]);
        expect(attempt.status()).toBe(400);
        await expect(page.getByText("Erro ao fazer login")).toBeVisible();
    });
    await shot("wrong-password", { fullPage: false });

    await step("Admin logs in through the login page", async () => {
        await login("admin");
        await page.getByTestId("testMyAccountItem").click();
        await expect(page.getByTestId("testLogoutItem")).toBeVisible();
        await expect(page.getByTestId("testadminItem")).toBeVisible();
    });
    await shot("logged-in-menu", { fullPage: false });

    await step("Logout returns the login item", async () => {
        await page.keyboard.press("Escape");
        await logout();
        await page.getByTestId("testMyAccountItem").click();
        await expect(page.getByTestId("testLoginItem")).toBeVisible();
    });
    await shot("logged-out-menu", { fullPage: false });
};
