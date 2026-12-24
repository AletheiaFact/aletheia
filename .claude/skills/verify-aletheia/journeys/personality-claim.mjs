// Features: personality (features/personality.md) and claim
// (features/claim.md). An admin adds a public figure from Wikidata, then
// creates a speech claim for them and opens its first sentence.
import { addPersonality, createSpeechClaim, personality } from "./lib/claim.mjs";

export default async ({ page, expect, step, shot, field, login, uid }) => {
    const ctx = { page, expect, field };
    const title = `Claim ${uid}`;

    await step("Admin logs in", () => login("admin"));

    await step(`Float button > Add personality > search Wikidata > choose ${personality.name}`, () =>
        addPersonality(ctx)
    );
    await shot("personality-page");

    await step("Float button > Add claim > Speech: fill and publish", () => createSpeechClaim(ctx, title));
    await shot("claim-page");

    await step("Clicking the first sentence opens its review drawer", async () => {
        await page.getByTestId("frase1").click();
        await expect(page.getByTestId("testSeeFullReview")).toBeVisible();
        await expect(page.getByTestId("testAddFactCheckReviewButton")).toBeVisible();
    });
    // A drawer is position:fixed: a full-page shot stitches it badly.
    await shot("sentence-drawer", { fullPage: false });

    await step("A reload still shows the claim (it was saved)", async () => {
        await page.reload();
        await expect(page.getByRole("heading", { name: title })).toBeVisible();
    });
};
