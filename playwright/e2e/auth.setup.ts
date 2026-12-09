import { test as setup } from "@playwright/test";
import { AUTH_FILE, login } from "../support/auth";

// A trace would record the typed password.
setup.use({ trace: "off" });

setup("log in as the seeded user", async ({ page }) => {
    await login(page);
    await page.context().storageState({ path: AUTH_FILE });
});
