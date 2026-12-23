// Feature: verification request (features/verification-request.md).
// A fact-checker creates one and sees it on the board; an admin edits it.
export default async ({ page, expect, step, shot, field, login, logout, uid }) => {
    const content = `Denúncia ${uid}: um vídeo diz que a vacina muda o DNA.`;
    let requestPath;
    const today = new Date().getDate();
    const pickDay = async (day) => {
        await page.getByTestId("testSelectDate").first().click();
        await page.locator('button[role="gridcell"]', { hasText: new RegExp(`^${day}$`) }).first().click();
    };

    await step("Fact-checker opens the form from the float button", async () => {
        await login("fact-checker");
        await page.getByTestId("testFloatButton").click();
        await page.getByTestId("testFloatButtonAddVerificationRequest").click();
        await expect(page).toHaveURL(/\/verification-request\/create/, { timeout: 120_000 });
    });

    await step("Saving an empty form shows the required-field errors", async () => {
        await page.getByTestId("testSaveButton").click();
        await expect(page.getByTestId("testClaimReviewErrorcontent")).toBeVisible();
        await expect(page.getByTestId("testClaimReviewErrorpublicationDate")).toBeVisible();
        await expect(page).toHaveURL(/\/verification-request\/create/);
    });
    await shot("required-errors");

    await step("Fill every field and save", async () => {
        await field("testClaimReviewcontent").fill(content);
        await pickDay(today);
        await page.getByTestId("testClaimReviewreportType").click();
        await page.getByText("Discurso", { exact: true }).click();
        await page.getByTestId("testClaimReviewimpactArea").click();
        await page.locator("li", { hasText: "Ciência e Tecnologia" }).first().click();
        await field("testClaimReviewheardFrom").fill(`Grupo de família ${uid}`);
        await field("testClaimReviewsource").fill("https://wikimedia.org");
        await field("testClaimReviewemail").fill(`vr-${uid}@example.org`);
        await shot("filled-form");
        await page.getByTestId("testSaveButton").click();
        await expect(page).toHaveURL(/\/verification-request\/(?!create)[\w-]+$/, { timeout: 120_000 });
        requestPath = new URL(page.url()).pathname;
    });

    await step("The page shows each saved field; no edit button for a fact-checker", async () => {
        await expect(page.getByTestId("testVerificationRequestContent")).toContainText(uid);
        await expect(page.getByTestId("testVerificationRequestReportType")).toContainText("Discurso");
        await expect(page.getByTestId("testVerificationRequestImpactArea")).toContainText("Ciência e Tecnologia");
        await expect(page.getByTestId("testVerificationRequestSourceChannel")).toContainText("Web");
        await expect(page.getByTestId("testVerificationRequestHeardFrom")).toContainText(uid);
        await expect(page.getByTestId("testVerificationRequestPublicationDate")).toBeVisible();
        await expect(page.getByTestId("testVerificationRequestSource0")).toContainText("wikimedia.org");
        await expect(page.getByTestId("testVerificationRequestEditButton")).toHaveCount(0);
    });
    await shot("detail-fact-checker");

    await step("Staff see the request on the board", async () => {
        await page.goto("/verification-request");
        await expect(page.getByTestId("testVerificationRequestCardContent0")).toBeVisible();
        await expect(page.getByText(uid).first()).toBeVisible();
    });
    await shot("board");

    await step("Admin edits: adds a source and changes the date", async () => {
        await logout();
        await login("admin");
        await page.goto(requestPath);
        await page.getByTestId("testVerificationRequestEditButton").click();
        await page.getByTestId("testClaimReviewsource-addSources").click();
        await field("testClaimReviewsourceEdit-1").fill("https://www.who.int");
        await pickDay(today > 1 ? today - 1 : today);
        await shot("edit-form", { fullPage: false });
        await page.getByTestId("testSaveButton").click();
        await expect(page.getByTestId("testVerificationRequestSource1")).toBeVisible();
    });

    await step("A reload shows the new source", async () => {
        await page.reload();
        await expect(page.getByTestId("testVerificationRequestSource1")).toContainText("who.int");
    });
    await shot("detail-after-edit");
};
