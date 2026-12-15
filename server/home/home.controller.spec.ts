import { HomeController } from "./home.controller";

const fullPersonality = {
    _id: "6adc35c2e91ab00d7c8e1d3b",
    isHidden: false,
    name: "Luiz Inácio Lula da Silva",
    slug: "luiz-inacio-lula-da-silva",
    description: "presidente",
    avatar: "https://example.org/120px.jpg",
    image: "https://example.org/500px.jpg",
    wikidata: "Q37181",
    wikipedia: "https://pt.wikipedia.org/wiki/Lula",
    twitterAccounts: ["LulaOficial"],
    createdAt: "2026-10-24T04:36:18.281Z",
    __v: 0,
};

const buildController = () => {
    const viewService = { render: vi.fn().mockResolvedValue(undefined) };
    const controller = new HomeController(
        viewService as any,
        {
            combinedListAll: vi.fn().mockResolvedValue({ personalities: [] }),
        } as any,
        { getHomeStats: vi.fn().mockResolvedValue({}) } as any,
        { listAll: vi.fn().mockResolvedValue([]) } as any,
        {} as any,
        {
            listAll: vi.fn().mockResolvedValue({
                data: [
                    {
                        content: { content: "texto" },
                        personality: fullPersonality,
                        claim: { contentModel: "Speech", slug: "c" },
                    },
                ],
            }),
        } as any,
        {} as any,
        { isEnableEventsFeature: vi.fn().mockReturnValue(false) } as any
    );
    return { controller, viewService };
};

describe("HomeController.showHome", () => {
    it("renders /home-page with review personalities reduced to the card fields", async () => {
        const { controller, viewService } = buildController();

        await controller.showHome(
            { url: "/", params: {}, language: "pt" } as any,
            {} as any
        );

        const [, , page, query] = viewService.render.mock.calls[0];
        expect(page).toBe("/home-page");
        expect(Object.keys(query.reviews[0].personality).sort()).toEqual(
            ["_id", "avatar", "description", "isHidden", "name", "slug"].sort()
        );
        expect(query.reviews[0].claim).toEqual({
            contentModel: "Speech",
            slug: "c",
        });
    });
});
