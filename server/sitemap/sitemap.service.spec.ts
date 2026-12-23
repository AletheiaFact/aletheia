import { NotFoundException } from "@nestjs/common";
import { PAGES_PER_SITEMAP, SitemapService } from "./sitemap.service";

const ORIGIN = "https://example.org";

const build = ({
    reviews = [] as any[],
    claims = [] as any[],
    events = false,
} = {}) =>
    new SitemapService(
        {
            listReviews: async () => reviews,
            listClaims: async () => claims,
            listPersonalities: async () => [],
            listEvents: async () => [{ id: "1", path: "/event/x" }],
        } as any,
        { isEnableEventsFeature: () => events } as any,
        { get: () => ORIGIN } as any
    );

const review = (path: string) => ({
    kind: "claim",
    path,
    updatedAt: new Date("2026-02-01T10:00:00Z"),
});

describe("SitemapService", () => {
    it("indexes one file per section that has pages", async () => {
        const xml = await build({ reviews: [review("/claim/a")] }).getIndex();
        expect(xml).toContain(
            `<loc>${ORIGIN}/sitemaps/reviews-1.xml</loc><lastmod>2026-02-01T10:00:00.000Z</lastmod>`
        );
        expect(xml).toContain(`${ORIGIN}/sitemaps/pages-1.xml`);
        expect(xml).not.toContain("claims-1");
        expect(xml).not.toContain("events-1");
    });

    it("lists a page in each language with reciprocal alternates", async () => {
        const xml = await build({
            reviews: [review("/claim/a&b")],
        }).getFile("reviews-1");
        const urls = xml.match(/<url>.*<\/url>/g)!;
        expect(urls.map((url) => /<loc>(.*?)<\/loc>/.exec(url)![1])).toEqual(
            expect.arrayContaining([
                `${ORIGIN}/claim/a&amp;b`,
                `${ORIGIN}/en/claim/a&amp;b`,
            ])
        );
        for (const url of urls) {
            expect(url).toContain(
                `hreflang="x-default" href="${ORIGIN}/claim/a&amp;b"`
            );
            expect(url).toContain(
                `hreflang="en" href="${ORIGIN}/en/claim/a&amp;b"`
            );
            expect(url).toContain(
                "<lastmod>2026-02-01T10:00:00.000Z</lastmod>"
            );
        }
    });

    it("splits a section that does not fit in one file", async () => {
        const claims = Array.from(
            { length: PAGES_PER_SITEMAP + 1 },
            (_, index) => ({ path: `/claim/${index}` })
        );
        const service = build({ claims });
        expect(await service.getIndex()).toContain("claims-2.xml");
        expect(await service.getFile("claims-2")).toContain(
            `/claim/${PAGES_PER_SITEMAP}<`
        );
        await expect(service.getFile("claims-3")).rejects.toThrow(
            NotFoundException
        );
    });

    it("lists a page once when two reviews share it", async () => {
        const xml = await build({
            reviews: [review("/claim/a"), review("/claim/a")],
        }).getFile("reviews-1");
        expect(
            xml.match(new RegExp(`<loc>${ORIGIN}/claim/a<`, "g"))
        ).toHaveLength(1);
    });

    it("lists events only while the feature is on", async () => {
        await expect(build().getFile("events-1")).rejects.toThrow(
            NotFoundException
        );
        expect(await build({ events: true }).getFile("events-1")).toContain(
            "/event/x"
        );
    });

    it("leaves out pages that need an account", async () => {
        const xml = await build().getFile("pages-1");
        expect(xml).not.toMatch(/login|profile/);
    });

    it.each(["constructor-1", "reviews", "reviews-0", "reviews-1x"])(
        "answers 404 for %s",
        async (file) => {
            await expect(
                build({ reviews: [review("/claim/a")] }).getFile(file)
            ).rejects.toThrow(NotFoundException);
        }
    );
});
