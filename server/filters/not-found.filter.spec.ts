import { NotFoundException } from "@nestjs/common";
import { NotFoundFilter } from "./not-found.filter";

const run = async (path: string, viewService?: any) => {
    const response: any = {
        headersSent: false,
        status: vi.fn().mockReturnThis(),
        setHeader: vi.fn().mockReturnThis(),
        type: vi.fn().mockReturnThis(),
        json: vi.fn(),
        send: vi.fn(),
        redirect: vi.fn(),
    };
    const request = { originalUrl: path, path };
    await new NotFoundFilter(viewService).catch(new NotFoundException(), {
        switchToHttp: () => ({
            getResponse: () => response,
            getRequest: () => request,
        }),
    } as any);
    return response;
};

describe("NotFoundFilter", () => {
    it("renders the 404 page at the same URL with status 404", async () => {
        const render = vi.fn();
        const response = await run("/claim/missing", { render });
        expect(response.status).toHaveBeenCalledWith(404);
        expect(render).toHaveBeenCalledWith(
            expect.anything(),
            response,
            "/404-page",
            {}
        );
        expect(response.redirect).not.toHaveBeenCalled();
    });

    it("answers API requests with JSON", async () => {
        const response = await run("/api/claim/missing", { render: vi.fn() });
        expect(response.json).toHaveBeenCalledWith({
            status: 404,
            message: "Not Found",
        });
    });

    it("answers in plain text for a file or when it cannot render", async () => {
        const render = vi.fn().mockRejectedValue(new Error("boom"));
        for (const response of [
            await run("/sitemaps/none-1.xml", { render }),
            await run("/claim/missing", { render }),
            await run("/claim/missing"),
        ]) {
            expect(response.status).toHaveBeenCalledWith(404);
            expect(response.send).toHaveBeenCalledWith("Not Found");
        }
    });
});
