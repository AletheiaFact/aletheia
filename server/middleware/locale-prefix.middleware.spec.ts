import express from "express";
import request from "supertest";
import { localePrefixMiddleware } from "./locale-prefix.middleware";
import { GetLanguageMiddleware } from "./language.middleware";

const cookieParser = require("cookie-parser");

describe("language prefix in the URL", () => {
    const app = express();
    app.use(cookieParser());
    app.use(localePrefixMiddleware);
    app.use((req, res, next) =>
        new GetLanguageMiddleware().use(req as any, res, next)
    );
    app.get("/moved", (_req, res) => res.redirect("/claim/new"));
    app.get("/away", (_req, res) => res.redirect(301, "https://example.org/"));
    app.get("*", (req: any, res) =>
        res.json({ url: req.url, language: req.language })
    );

    it("removes the prefix and uses it as the page's language", async () => {
        const { body } = await request(app).get("/en/claim/x?page=2");
        expect(body).toEqual({ url: "/claim/x?page=2", language: "en" });
    });

    it("beats the visitor's cookie, so a URL has one language", async () => {
        const { body } = await request(app)
            .get("/en/claim/x")
            .set("Cookie", "default_language=pt");
        expect(body.language).toBe("en");
    });

    it("keeps the cookie on a bare path and defaults to Portuguese", async () => {
        const withCookie = await request(app)
            .get("/claim/x")
            .set("Cookie", "default_language=en");
        expect(withCookie.body.language).toBe("en");
        const without = await request(app).get("/claim/x");
        expect(without.body.language).toBe("pt");
    });

    it("ignores a cookie with a language the site does not have", async () => {
        const { body } = await request(app)
            .get("/claim/x")
            .set("Cookie", "default_language=xx");
        expect(body.language).toBe("pt");
    });

    it("sends the default language's prefix to the bare path", async () => {
        const response = await request(app).get("/pt/claim/x");
        expect(response.status).toBe(301);
        expect(response.headers.location).toBe("/claim/x");
    });

    it("never redirects /pt//host off the site", async () => {
        const response = await request(app).get("/pt//example.org");
        expect(response.headers.location).toBe("/example.org");
    });

    it("keeps the language on redirects inside the site only", async () => {
        const inside = await request(app).get("/en/moved");
        expect(inside.headers.location).toBe("/en/claim/new");
        const outside = await request(app).get("/en/away");
        expect(outside.status).toBe(301);
        expect(outside.headers.location).toBe("https://example.org/");
    });

    it("leaves API paths alone", async () => {
        const { body } = await request(app).get("/en/api/claim");
        expect(body.url).toBe("/en/api/claim");
    });
});
