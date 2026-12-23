import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { NextServer, RequestHandler } from "next/dist/server/next";
import { ConfigService } from "@nestjs/config";
import type { Request, Response } from "express";
import type { DocumentMeta } from "../../lib/document-meta";
import { PageMetaService } from "../public-content/page-meta.service";
import type { BaseRequest } from "../types";
import { Environments } from "../types/enums";
const createServer = require("next");

/** `_document.tsx` reads `documentMeta` from the request. */
type RenderedRequest = Request & { documentMeta?: DocumentMeta | null };

@Injectable()
export class ViewService implements OnModuleInit {
    private server: NextServer;
    private readonly logger = new Logger("ViewService");

    constructor(
        private configService: ConfigService,
        private readonly pageMeta: PageMetaService
    ) {}

    async onModuleInit(): Promise<void> {
        try {
            this.server = createServer({
                dev: process.env.ENVIRONMENT === Environments.WATCH_DEV,
                dir: this.configService.get<string>("nextjs.dir") || "./",
            });
            await this.server.prepare();
        } catch (error) {
            this.logger.error("Failed to load NextServer", error);
        }
    }

    getRequestHandler(): RequestHandler {
        return this.server.getRequestHandler();
    }

    async render(
        req: Request,
        res: Response,
        pathname: string,
        queryObject: any
    ): Promise<void> {
        (req as RenderedRequest).documentMeta = await this.pageMeta.resolve(
            req as BaseRequest,
            pathname,
            queryObject
        );
        const query = { props: JSON.stringify(queryObject) };

        return this.server.render(req, res, pathname, query);
    }
}
