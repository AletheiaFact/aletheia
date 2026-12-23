// Features: repository (features/repository.md), image claim
// (features/claim.md) and an existing personality (features/personality.md).
// An admin creates a speech and an image claim, then finds them in /claim
// with the tabs, a content-type filter and a search with no result.
import { addPersonality, createImageClaim, createSpeechClaim, personality } from "./lib/claim.mjs";

export default async ({ page, expect, step, shot, field, login, uid }) => {
    const ctx = { page, expect, field };
    const speechTitle = `Speech ${uid}`;
    const imageTitle = `Image ${uid}`;
    const results = () => page.getByTestId("testRepositoryResults");
    const imageFilter = () => page.locator("[data-cy=testRepositoryContentModel-Image] input");

    await step("Admin logs in and adds the personality", async () => {
        await login("admin");
        await addPersonality(ctx);
    });

    await step("Searching again offers Veja o perfil, which opens the same page", async () => {
        await page.goto("/personality/search");
        await field("testInputSearchPersonality").fill(personality.name);
        const button = page.getByTestId(personality.name).first();
        await expect(button).toContainText(/Veja o perfil/i, { timeout: 60_000 });
        await button.click();
        await expect(page).toHaveURL(new RegExp(`/personality/${personality.slug}$`), { timeout: 120_000 });
    });

    await step("Admin creates a speech claim", () => createSpeechClaim(ctx, speechTitle));

    await step("Admin creates an image claim without a personality", async () => {
        await page.goto("/");
        await createImageClaim(ctx, imageTitle, uid);
    });
    await shot("image-claim");

    await step("/claim opens on the fact-checks tab", async () => {
        await page.goto("/claim");
        await expect(page.getByTestId("testRepositoryReviewsTab")).toHaveAttribute("aria-selected", "true");
    });

    await step("The claims tab lists both claims", async () => {
        await page.getByTestId("testRepositoryClaimsTab").click();
        await expect(page).toHaveURL(/tab=claims/);
        await expect(results()).toContainText(imageTitle);
        await expect(results()).toContainText(speechTitle);
    });
    await shot("claims-tab");

    await step("Filter Imagem keeps only the image claim, also after a reload", async () => {
        await imageFilter().check();
        await expect(page).toHaveURL(/contentModel=Image/);
        await expect(page.getByTestId("testRepositoryActiveFilter-contentModel-Image")).toBeVisible();
        await expect(results()).toContainText(imageTitle);
        await expect(results()).not.toContainText(speechTitle);
        await page.reload();
        await expect(imageFilter()).toBeChecked();
        await expect(results()).not.toContainText(speechTitle);
    });
    await shot("filter-image");

    await step("Clear filters; a search with no result shows the empty state", async () => {
        await page.getByTestId("testRepositoryClearFilters").click();
        await expect(page).toHaveURL(/\?tab=claims$/);
        await page.locator("[data-cy=testRepositorySearch] input").fill(`nada-${uid}-zzz`);
        await expect(page.getByTestId("testRepositoryEmpty")).toBeVisible();
        await page.getByTestId("testRepositoryEmptyClear").click();
        await expect(page.locator("[data-cy=testRepositorySearch] input")).toHaveValue("");
        await expect(results()).toContainText(speechTitle);
    });
    await shot("search-cleared");
};
