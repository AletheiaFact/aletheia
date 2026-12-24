// Features: auth (features/auth.md) and the role gates of personality, claim
// and verification request: what each role sees in the user menu and the
// float button, and the pages it cannot open.
export default async ({ page, expect, step, shot, login, logout, note }) => {
    const menu = () => page.getByTestId("testMyAccountItem").click();
    const closeMenu = () => page.keyboard.press("Escape");

    await step("Visitor: no float button; menu has login and register", async () => {
        await page.goto("/");
        await expect(page.getByTestId("testMyAccountItem")).toBeVisible();
        await expect(page.getByTestId("testFloatButton")).toHaveCount(0);
        await menu();
        await expect(page.getByTestId("testLoginItem")).toBeVisible();
        await expect(page.getByTestId("testRegisterItem")).toBeVisible();
    });
    await shot("visitor-menu", { fullPage: false });

    await step("Visitor: register item opens the sign-up form", async () => {
        await page.getByTestId("testRegisterItem").click();
        await expect(page).toHaveURL(/\/sign-up/, { timeout: 120_000 });
        await expect(page.getByText("Crie uma nova conta")).toBeVisible();
    });
    await shot("sign-up", { fullPage: false });

    await step("Visitor: login item goes through /profile to /login", async () => {
        await page.goto("/");
        await menu();
        const viaProfile = page.waitForRequest((r) => new URL(r.url()).pathname === "/profile");
        await page.getByTestId("testLoginItem").click();
        await viaProfile;
        await expect(page).toHaveURL(/\/login/, { timeout: 120_000 });
        await expect(page.getByTestId("loginButton")).toBeVisible();
    });

    await step("Visitor: protected pages send to /login", async () => {
        await page.goto("/personality/search");
        await expect(page).toHaveURL(/\/login/);
        await page.goto("/verification-request/create");
        await expect(page).toHaveURL(/\/login/);
    });

    await step("Regular: menu has profile, no work items", async () => {
        await login("regular");
        await menu();
        await expect(page.getByTestId("testProfileItem")).toBeVisible();
        await expect(page.getByTestId("testLogoutItem")).toBeVisible();
        await expect(page.getByTestId("testKanbanItem")).toHaveCount(0);
        await expect(page.getByTestId("testadminItem")).toHaveCount(0);
    });
    await shot("regular-menu", { fullPage: false });

    await step("Regular: float button offers only add personality", async () => {
        await closeMenu();
        await page.getByTestId("testFloatButton").click();
        await expect(page.getByTestId("testFloatButtonAddPersonality")).toBeVisible();
        await expect(page.getByTestId("testFloatButtonAddClaim")).toHaveCount(0);
        await expect(page.getByTestId("testFloatButtonAddVerificationRequest")).toHaveCount(0);
    });
    await shot("regular-float-button", { fullPage: false });

    await step("Regular: create request page is refused", async () => {
        const response = await page.goto("/verification-request/create");
        expect(response.status() === 401 || /\/unauthorized/.test(page.url())).toBe(true);
        await expect(page.getByTestId("testSaveButton")).toHaveCount(0);
        if (response.status() === 401) {
            note("The create page answered a raw JSON 401, not the /unauthorized page (known product bug).");
        }
    });
    await shot("regular-unauthorized", { fullPage: false });

    await step("Regular: /verification-request shows the dashboard, no board", async () => {
        await page.goto("/verification-request");
        await expect(page.getByText("Painel de Denúncias")).toBeVisible();
        await expect(page.getByTestId("testVerificationRequestCardContent0")).toHaveCount(0);
    });
    await shot("regular-vr-dashboard");

    await step("Fact-checker: menu has kanban only; float button has claim and request", async () => {
        await logout();
        await login("fact-checker");
        await menu();
        await expect(page.getByTestId("testKanbanItem")).toBeVisible();
        await expect(page.getByTestId("testadminItem")).toHaveCount(0);
        await closeMenu();
        await page.getByTestId("testFloatButton").click();
        await expect(page.getByTestId("testFloatButtonAddClaim")).toBeVisible();
        await expect(page.getByTestId("testFloatButtonAddVerificationRequest")).toBeVisible();
    });
    await shot("fact-checker-float-button", { fullPage: false });

    await step("Admin: menu has profile, kanban, admin, badges, namespaces", async () => {
        await page.keyboard.press("Escape");
        await logout();
        await login("admin");
        await menu();
        for (const id of ["testProfileItem", "testKanbanItem", "testadminItem", "testbadgesItem", "testnamespaceItem"]) {
            await expect(page.getByTestId(id)).toBeVisible();
        }
    });
    await shot("admin-menu", { fullPage: false });
};
