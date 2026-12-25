import { expect, Page, test } from "@playwright/test";
import {
    goToLoginPage,
    login,
    submitLoginForm,
    user,
} from "../../support/auth";

// Each test logs in on its own: logging out of the saved session would end it
// for the other specs. A trace would record the typed password.
test.use({ trace: "off" });

const expectRejectedLogin = async (
    page: Page,
    email: string,
    password: string
) => {
    await goToLoginPage(page);
    const loginRequest = page.waitForResponse(
        (response) =>
            response.request().method() === "POST" &&
            response.url().includes("/api/.ory/self-service/login")
    );
    await submitLoginForm(page, email, password);
    expect((await loginRequest).status()).toBe(400);
    await expect(page.getByText("Erro ao fazer login")).toBeVisible();
};

test.describe("Login tests", () => {
    test("Should login with valid credentials", async ({ page }) => {
        await login(page);
    });

    test("Should not login with invalid password", async ({ page }) => {
        await expectRejectedLogin(page, user.email, "invalidPassword123");
    });

    test("Should not login with invalid email", async ({ page }) => {
        await expectRejectedLogin(
            page,
            "invalidEmail@alethieiafact.org",
            user.password
        );
    });

    test("Should logout successfully", async ({ page }) => {
        await login(page);
        const logout = page.waitForResponse((response) =>
            response.url().includes("/api/.ory/sessions/whoami")
        );
        await page.getByTestId("testMyAccountItem").click();
        await page.getByTestId("testLogoutItem").click();
        await logout;
        await page.getByTestId("testMyAccountItem").click();
        await expect(page.getByTestId("testLoginItem")).toBeVisible();
    });
});
