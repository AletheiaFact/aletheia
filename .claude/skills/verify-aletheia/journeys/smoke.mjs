// Feature: screens (features/screens.md). Every main screen loads and shows
// its content, first as a visitor, then logged in as admin. Use it to prove a
// refactor or a shared-component change broke no screen.
//
// A row's `ready` is the element that proves the screen rendered its content.
const heading = (name) => (page) => page.getByRole("heading", { name, exact: true });
const testId = (id) => (page) => page.getByTestId(id);

const publicScreens = [
    { name: "home", path: "/", ready: (page) => page.getByRole("button", { name: "Ver checagens recentes" }) },
    { name: "login", path: "/login", ready: testId("loginButton") },
    { name: "sign-up", path: "/sign-up", ready: testId("nameInputCreateAccount") },
    { name: "personality-list", path: "/personality", ready: (page) => page.getByRole("link", { name: "Incluir personalidade" }) },
    { name: "claim-list", path: "/claim", ready: testId("testRepositoryClaimsTab") },
    { name: "verification-request-list", path: "/verification-request", ready: heading("Denúncias") },
    { name: "sources", path: "/source", ready: (page) => page.getByText("Não encontrou o que procurava?") },
    { name: "about", path: "/about", ready: heading(/^Democratizando/) },
    { name: "privacy-policy", path: "/privacy-policy", ready: heading("Política de Privacidade") },
    { name: "code-of-conduct", path: "/code-of-conduct", ready: heading("Código de Conduta") },
    { name: "supportive-materials", path: "/supportive-materials", ready: heading("Materiais de Apoio") },
];

const adminScreens = [
    { name: "kanban", path: "/kanban", ready: testId("testDateRangeInput") },
    { name: "profile", path: "/profile", ready: testId("submitChangePasswordButton") },
    { name: "admin", path: "/admin", ready: heading("Área administrativa") },
    { name: "admin-badges", path: "/admin/badges", ready: heading("Área de Insígnias") },
    { name: "admin-namespaces", path: "/admin/name-spaces", ready: heading("Área de namespaces") },
];

export default async ({ page, expect, step, shot, login, note }) => {
    const failures = [];
    // A failed screen marks its step failed and the run goes on to the next.
    const visit = async (screen) => {
        try {
            await step(`${screen.path} loads (${screen.name})`, async () => {
                try {
                    const response = await page.goto(screen.path);
                    expect(response?.status(), `HTTP status of ${screen.path}`).toBeLessThan(400);
                    await expect(screen.ready(page)).toBeVisible({ timeout: 60_000 });
                } finally {
                    await shot(screen.name);
                }
            });
        } catch (error) {
            failures.push(`${screen.path}: ${error.message.split("\n")[0]}`);
        }
    };

    for (const screen of publicScreens) await visit(screen);
    await step("Log in as admin", () => login("admin"));
    for (const screen of adminScreens) await visit(screen);

    failures.forEach((failure) => note(`screen failed: ${failure}`));
    expect(failures, "screens that did not load").toEqual([]);
};
