import { Inject, Injectable, Logger } from "@nestjs/common";
import { SitemapStream, streamToPromise } from "sitemap";
import type { IClaimService } from "../interfaces/claim.service.interface";
import { ClaimReviewService } from "../claim-review/claim-review.service";
import type { IPersonalityService } from "../interfaces/personality.service.interface";
import { NameSpaceEnum } from "../auth/name-space/schemas/name-space.schema";
import { toError } from "../util/error-handling";
import { INSTITUTIONAL_PAGES } from "../../lib/institutional-pages";
const axios = require("axios");

@Injectable()
export class SitemapService {
    constructor(
        @Inject("PersonalityService")
        private readonly personalityService: IPersonalityService,
        @Inject("ClaimService") private claimService: IClaimService,
        private claimReviewService: ClaimReviewService
    ) {}
    private readonly logger = new Logger("SitemapService");

    async getSitemap(hostname: string) {
        const sites: any[] = [
            { url: "/" },
            { url: "/about" },
            { url: "/privacy-policy" },
            { url: "/code-of-conduct" },
            ...Object.values(INSTITUTIONAL_PAGES).map((url) => ({ url })),
            { url: "/login" },
            { url: "/profile" },
            { url: "/personality" },
        ];

        const personalities: any[] = await this.personalityService.listAll(
            0,
            0,
            "asc",
            {},
            "pt",
            false
        );

        for (const personality of personalities) {
            if (!personality) {
                continue;
            }
            sites.push({ url: `/personality/${personality.slug}` });
            const claims = await this.claimService.listAll(0, 0, "asc", {
                personality: personality._id,
                // The URLs below have no namespace prefix
                nameSpace: NameSpaceEnum.Main,
            });

            for (const claim of claims.data) {
                sites.push({
                    url: `/personality/${personality.slug}/claim/${claim.slug}`,
                });
                // This line may cause a false positive in sonarCloud because if we remove the await, we cannot iterate through the results
                const reviews =
                    await this.claimReviewService.getReviewClassificationCountsByClaimId(
                        claim._id
                    );
                for (const review of reviews) {
                    sites.push({
                        url: `/personality/${personality.slug}/claim/${claim.slug}/sentence/${review._id.data_hash}`,
                        priority: 1,
                    });
                }
            }
        }
        const sitemapStream = new SitemapStream({
            hostname,
        });
        for (const site of sites) {
            sitemapStream.write(site);
        }
        sitemapStream.end();

        return streamToPromise(sitemapStream);
    }

    async submitSitemap(hostname: string) {
        try {
            await axios.get(
                `https://google.com/ping?sitemap=${hostname}/sitemap.xml`
            );
            return "Sitemap submitted";
        } catch (error) {
            const err = toError(error);
            const message =
                "Error while submitting sitemap to search engine: " +
                err.message;
            this.logger.error(message);
            return message;
        }
    }
}
