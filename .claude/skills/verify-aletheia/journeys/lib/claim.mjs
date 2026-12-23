// Shared user paths for journeys that need a personality and a claim. Call
// them inside step() so the evidence names each action.
import zlib from "node:zlib";

export const personality = { name: "Oprah Winfrey", slug: "oprah-winfrey" };

// A 64x64 PNG whose pixels come from seed. The server refuses an image it
// already stored (same bytes) by sending the user to the old claim, so each
// run needs new bytes.
export function uniquePng(seed) {
    const crcTable = Array.from({ length: 256 }, (_, n) => {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        return c >>> 0;
    });
    const crc32 = (buf) => {
        let c = 0xffffffff;
        for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
        return (c ^ 0xffffffff) >>> 0;
    };
    const chunk = (type, data) => {
        const len = Buffer.alloc(4);
        len.writeUInt32BE(data.length);
        const body = Buffer.concat([Buffer.from(type), data]);
        const crc = Buffer.alloc(4);
        crc.writeUInt32BE(crc32(body));
        return Buffer.concat([len, body, crc]);
    };
    const size = 64;
    const header = Buffer.alloc(13);
    header.writeUInt32BE(size, 0);
    header.writeUInt32BE(size, 4);
    header[8] = 8; // bit depth
    header[9] = 2; // RGB
    const seedBytes = Buffer.from(seed);
    const rows = [];
    for (let y = 0; y < size; y++) {
        const row = Buffer.alloc(1 + size * 3);
        for (let x = 0; x < size; x++) {
            const s = seedBytes[(x + y) % seedBytes.length];
            row[1 + x * 3] = (s * 7 + x * 4) & 0xff;
            row[2 + x * 3] = (s * 3 + y * 4) & 0xff;
            row[3 + x * 3] = (s * 5) & 0xff;
        }
        rows.push(row);
    }
    return Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        chunk("IHDR", header),
        chunk("IDAT", zlib.deflateSync(Buffer.concat(rows))),
        chunk("IEND", Buffer.alloc(0)),
    ]);
}

// Float button > Add personality > search Wikidata > choose the result.
// Choosing a personality that already exists opens their page too.
export async function addPersonality({ page, expect, field }) {
    await page.goto("/");
    await page.getByTestId("testFloatButton").click();
    await page.getByTestId("testFloatButtonAddPersonality").click();
    await expect(page).toHaveURL(/\/personality\/search/);
    await field("testInputSearchPersonality").fill(personality.name);
    await expect(page.getByTestId(personality.name).first()).toBeVisible({ timeout: 60_000 });
    await page.getByTestId(personality.name).first().click();
    await expect(page).toHaveURL(new RegExp(`/personality/${personality.slug}$`));
    await expect(page.getByRole("heading", { name: personality.name })).toBeVisible();
}

// From the personality page: float button > Add claim > Speech. Returns the
// claim URL path. The content has two sentences: frase1 and frase2. Their
// text includes the title, because sentences with the same text share their
// fact-check state across claims.
export async function createSpeechClaim({ page, expect, field }, title) {
    const slug = title.toLowerCase().replace(/\s+/g, "-");
    await page.getByTestId("testFloatButton").click();
    await page.getByTestId("testFloatButtonAddClaim").click();
    await page.getByTestId("testSelectTypeSpeech").click();
    await page.getByTestId("testSelectPersonality").click();
    await field("testTitleClaimForm").fill(title);
    await field("testContentClaim").fill(`A primeira frase de ${title}. A segunda frase de ${title}.`);
    await page.getByTestId("testSelectDate").first().click();
    const today = String(new Date().getDate());
    await page.locator('button[role="gridcell"]', { hasText: new RegExp(`^${today}$`) }).first().click();
    await field("testSource1").fill("https://aletheiafact.org");
    await page.getByTestId("testCheckboxAcceptTerms").click();
    await page.getByTestId("testSaveButton").click();
    const path = `/personality/${personality.slug}/claim/${slug}`;
    await expect(page).toHaveURL(new RegExp(path), { timeout: 60_000 });
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    return path;
}

// From any page: float button > Add claim > Image > continue without a
// personality. Uploads a new PNG built from uid. Returns the claim URL path.
export async function createImageClaim({ page, expect, field }, title, uid) {
    const slug = title.toLowerCase().replace(/\s+/g, "-");
    await page.getByTestId("testFloatButton").click();
    await page.getByTestId("testFloatButtonAddClaim").click();
    await page.getByTestId("testSelectTypeImage").click();
    await page.getByTestId("testContinueWithoutPersonality").click();
    await field("testTitleClaimForm").fill(title);
    await page.getByTestId("testSelectDate").first().click();
    const today = String(new Date().getDate());
    await page.locator('button[role="gridcell"]', { hasText: new RegExp(`^${today}$`) }).first().click();
    await field("testSource1").fill("https://aletheiafact.org");
    await page.setInputFiles('input[type="file"]', { name: `${uid}.png`, mimeType: "image/png", buffer: uniquePng(uid) });
    await page.getByTestId("testCheckboxAcceptTerms").click();
    await expect(page.getByTestId("testSaveButton")).toContainText("Publicar imagem");
    await page.getByTestId("testSaveButton").click();
    const path = `/claim/${slug}`;
    await expect(page).toHaveURL(new RegExp(`${path}$`), { timeout: 60_000 });
    await expect(page).toHaveTitle(new RegExp(title));
    return path;
}
