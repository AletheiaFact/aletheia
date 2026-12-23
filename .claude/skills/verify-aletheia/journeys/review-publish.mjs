// Feature: fact-check review (features/review-task.md), every stage:
// assign > report > send to reviewer > publish > visitor sees it.
import { addPersonality, createSpeechClaim } from "./lib/claim.mjs";

export default async ({ page, expect, step, shot, field, login, logout, users, uid }) => {
    const ctx = { page, expect, field };
    let claimPath;
    const openSentence = async () => {
        await page.goto(claimPath);
        await page.getByTestId("frase1").click();
        await expect(page.getByTestId("testSeeFullReview")).toBeVisible();
    };
    const confirm = () => page.getByTestId("testRecaptchaConfirm").click();
    const typeInto = async (testId, text) => {
        // Click the paragraph inside the field: a click on the card's
        // centre can leave the cursor in another field.
        await page.getByTestId(testId).locator("p").first().click();
        await page.keyboard.type(text);
        await expect(page.getByTestId(testId)).toContainText(text);
    };

    await step("Admin creates a claim", async () => {
        await login("admin");
        await addPersonality(ctx);
        claimPath = await createSpeechClaim(ctx, `Full ${uid}`);
    });

    await step(`Admin assigns ${users["fact-checker"].name}`, async () => {
        await page.getByTestId("frase1").click();
        await page.getByTestId("testAddFactCheckReviewButton").click();
        await field("testClaimReviewusersId").fill(users["fact-checker"].name);
        await page.getByRole("option", { name: users["fact-checker"].name }).click();
        await page.getByTestId("testClaimReviewASSIGN_USER").click();
        await confirm();
        await expect(page.getByTestId("testClassificationText")).toBeVisible();
        await expect(page.getByText(`Responsável: ${users["fact-checker"].name}`).first()).toBeVisible();
    });
    await shot("assigned", { fullPage: false });

    await step("Fact-checker writes the report", async () => {
        await page.getByTestId("testCloseReviewDrawer").click();
        await logout();
        await login("fact-checker");
        await openSentence();
        await expect(page.getByTestId("testClaimReviewsummary")).toBeVisible();
        await page.getByTestId("testClassificationText").click();
        await page.locator("[data-cy=arguable]").first().click();
        await typeInto("testClaimReviewsummary", `Resumo ${uid}.`);
        await typeInto("testClaimReviewquestions0", `Pergunta ${uid}?`);
        await typeInto("testClaimReviewreport", `Relatório ${uid}.`);
        await typeInto("testClaimReviewverification", `Como verificamos ${uid}.`);
        await page.getByTestId("testAddEditorSources").click();
        await field("testClaimReviewSourcesInput").fill("https://www.who.int");
        await page.getByTestId("testClaimReviewSourcesButton").click();
    });
    await shot("report-filled", { fullPage: false });

    await step("Fact-checker finishes the report", async () => {
        await page.getByTestId("testClaimReviewFINISH_REPORT").click();
        await confirm();
        await expect(page.getByTestId("testClaimReviewSELECTED_REVIEW")).toBeVisible();
    });
    await shot("reported", { fullPage: false });

    await step(`Fact-checker sends to ${users.reviewer.name}`, async () => {
        await page.getByTestId("testClaimReviewSELECTED_REVIEW").click();
        await field("testClaimReviewreviewerId").fill(users.reviewer.name);
        await page.getByRole("option", { name: users.reviewer.name }).click();
        await page.getByTestId("testClaimReviewSEND_TO_REVIEW").click();
        await confirm();
        await expect(page.getByText(`Revisor: ${users.reviewer.name}`).first()).toBeVisible();
        await expect(page.getByTestId("testClaimReviewPUBLISH")).toHaveCount(0);
    });
    await shot("in-review", { fullPage: false });

    await step("Reviewer publishes", async () => {
        await page.getByTestId("testCloseReviewDrawer").click();
        await logout();
        await login("reviewer");
        await openSentence();
        await page.getByTestId("testClaimReviewPUBLISH").click();
        await confirm();
        await expect(page.getByTestId("testClaimReviewPUBLISH")).toHaveCount(0);
    });
    await shot("published-reviewer", { fullPage: false });

    await step("A visitor sees the published classification, and no start button", async () => {
        await page.getByTestId("testCloseReviewDrawer").click();
        await logout();
        await openSentence();
        await expect(page.locator("[data-cy=arguable]").first()).toBeVisible();
        await expect(page.getByTestId("testAddFactCheckReviewButton")).toHaveCount(0);
    });
    await shot("published-visitor", { fullPage: false });

    await step("The full review page shows it too", async () => {
        // The first visit compiles the page: allow the click 120 s too.
        await page.getByTestId("testSeeFullReview").click({ timeout: 120_000 });
        await expect(page).toHaveURL(/\/sentence\//, { timeout: 120_000 });
        await expect(page.getByText(`Relatório ${uid}.`).first()).toBeVisible();
    });
    await shot("full-review-page");
};
