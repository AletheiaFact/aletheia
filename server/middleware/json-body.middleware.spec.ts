import express from "express";
import request from "supertest";
import { JsonBodyMiddleware } from "./json-body.middleware";

describe("JsonBodyMiddleware", () => {
    const app = express();
    const middleware = new JsonBodyMiddleware();
    app.use((req, res, next) => middleware.use(req, res, next));
    app.post("*", (req, res) => res.json({ length: req.body.text.length }));
    app.use((error: any, _req: any, res: any, _next: any) =>
        res.status(error.status).end()
    );
    const send = (path: string, length: number) =>
        request(app)
            .post(path)
            .send({ text: "a".repeat(length) });

    it("takes a batch of speeches", async () => {
        const res = await send("/api/congress/speeches", 1_000_000);
        expect(res.body).toEqual({ length: 1_000_000 });
        expect((await send("/api/congress/speeches", 6_000_000)).status).toBe(
            413
        );
    });

    it("keeps the default limit elsewhere", async () => {
        expect((await send("/api/claim", 1000)).status).toBe(200);
        expect((await send("/api/claim", 200_000)).status).toBe(413);
    });
});
