// Feature: fact-check review (features/review-task.md), first stage. An
// admin starts a fact-check on a sentence and assigns the fact-checker; the
// fact-checker logs in and finds the report form on that sentence.
import { addPersonality, createSpeechClaim } from "./lib/claim.mjs";

export default async ({ page, expect, step, shot, field, login, logout, users, uid }) => {
    const ctx = { page, expect, field };
    let claimPath;

    await step("Admin logs in", () => login("admin"));
    await step("Admin adds the personality from Wikidata", () => addPersonality(ctx));
    await step("Admin creates a speech claim", async () => {
        claimPath = await createSpeechClaim(ctx, `Review ${uid}`);
    });

    await step("First sentence > Start a fact-check opens the assignment form", async () => {
        await page.getByTestId("frase1").click();
        await page.getByTestId("testAddFactCheckReviewButton").click();
        await expect(page.getByTestId("testClaimReviewusersId")).toBeVisible();
    });
    await shot("assignment-form", { fullPage: false });

    await step(`Assign ${users["fact-checker"].name} and confirm`, async () => {
        await field("testClaimReviewusersId").fill(users["fact-checker"].name);
        await page.getByRole("option", { name: users["fact-checker"].name }).click();
        await page.getByTestId("testClaimReviewASSIGN_USER").click();
        // Review actions open a confirmation modal. Locally the captcha
        // provider is "none", so the modal has no widget: just confirm.
        await page.getByTestId("testRecaptchaConfirm").click();
        await expect(page.getByTestId("testClassificationText")).toBeVisible();
    });
    await shot("assigned", { fullPage: false });

    await step("Admin logs out; the fact-checker logs in", async () => {
        // The sentence drawer covers the header: close it first.
        await page.getByTestId("testCloseReviewDrawer").click();
        await logout();
        await login("fact-checker");
    });

    await step("The fact-checker opens the sentence and sees the report form", async () => {
        await page.goto(claimPath);
        await page.getByTestId("frase1").click();
        await expect(page.getByTestId("testClassificationText")).toBeVisible();
        await expect(page.getByTestId("testClaimReviewFINISH_REPORT")).toBeVisible();
        // The report editor loads after the buttons: wait for it before the shot.
        await expect(page.getByTestId("testClaimReviewsummary")).toBeVisible();
    });
    await shot("fact-checker-report-form", { fullPage: false });
};
