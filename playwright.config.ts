import { defineConfig, devices } from "@playwright/test";

const CI = !!process.env.CI;

export default defineConfig({
    testDir: "playwright/e2e",
    fullyParallel: false,
    forbidOnly: CI,
    retries: 0,
    workers: CI ? 1 : undefined,
    reporter: [["list"], ["html", { open: "never" }]],
    expect: { timeout: 15_000 },
    use: {
        baseURL: process.env.PLAYWRIGHT_BASE_URL || "http://localhost:3000",
        // The same data-cy attributes the Cypress suite uses.
        testIdAttribute: "data-cy",
        screenshot: "only-on-failure",
        trace: "retain-on-failure",
        video: "off",
    },
    projects: [
        { name: "setup", testMatch: /.*\.setup\.ts/ },
        {
            name: "chromium",
            use: { ...devices["Desktop Chrome"] },
            dependencies: ["setup"],
        },
    ],
});
