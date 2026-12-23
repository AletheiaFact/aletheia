import { Injectable, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import localConfig from "../../config/localConfig";
import { getSiteFeatures } from "../../src/utils/siteFeatures";
import {
    localeAlternates,
    localizePath,
    SITE_LOCALES,
} from "../../lib/locales";
import { FeatureFlagService } from "../feature-flag/feature-flag.service";
import { PublicContentService } from "../public-content/public-content.service";
import { renderSitemap, renderSitemapIndex } from "./sitemap.xml";

type Entry = { path: string; updatedAt?: Date };

/**
 * Pages per file. Each one takes an entry per language and every entry lists
 * all the alternates, so a file stays far below the protocol's limits of
 * 50,000 URLs and 50 MB.
 */
export const PAGES_PER_SITEMAP = 5000;

@Injectable()
export class SitemapService {
    constructor(
        private readonly publicContent: PublicContentService,
        private readonly featureFlagService: FeatureFlagService,
        private readonly configService: ConfigService
    ) {}

    /** `/sitemap.xml`: the list of the files below. */
    async getIndex(): Promise<string> {
        const sections = await Promise.all(
            Object.entries(this.sections()).map(async ([name, load]) => ({
                name,
                entries: await load(),
            }))
        );
        return renderSitemapIndex(
            sections.flatMap(({ name, entries }) =>
                Array.from(
                    { length: Math.ceil(entries.length / PAGES_PER_SITEMAP) },
                    (_, index) => ({
                        url: `${this.origin()}/sitemaps/${name}-${
                            index + 1
                        }.xml`,
                        lastmod: newest(pageOf(entries, index + 1)),
                    })
                )
            )
        );
    }

    /** `/sitemaps/<section>-<n>.xml` */
    async getFile(file: string): Promise<string> {
        const [, name, number] = /^([a-z]+)-([1-9]\d{0,4})$/.exec(file) ?? [];
        const sections = this.sections();
        const load =
            name && Object.hasOwn(sections, name) ? sections[name] : null;
        const entries = load ? pageOf(await load(), Number(number)) : [];
        if (!entries.length) {
            throw new NotFoundException();
        }

        const origin = this.origin();
        return renderSitemap(
            entries.flatMap(({ path, updatedAt }) => {
                const alternates = localeAlternates(origin, path);
                return SITE_LOCALES.map((locale) => ({
                    url: origin + localizePath(path, locale),
                    lastmod: updatedAt?.toISOString(),
                    alternates,
                }));
            })
        );
    }

    private origin(): string {
        return this.configService.get<string>("baseUrl") ?? "";
    }

    private sections(): Record<string, () => Promise<Entry[]>> {
        const reviews = (kind: "claim" | "source") => async () =>
            uniquePaths(
                (await this.publicContent.listReviews()).filter(
                    (review) => review.kind === kind
                )
            );
        return {
            pages: async () => this.staticPages(),
            reviews: reviews("claim"),
            sources: reviews("source"),
            claims: async () =>
                uniquePaths(await this.publicContent.listClaims()),
            personalities: async () =>
                uniquePaths(await this.publicContent.listPersonalities()),
            ...(this.featureFlagService.isEnableEventsFeature() && {
                events: async () =>
                    uniquePaths(await this.publicContent.listEvents()),
            }),
        };
    }

    private staticPages(): Entry[] {
        const { showAboutPage } = getSiteFeatures(localConfig);
        return [
            "/",
            "/claim",
            "/personality",
            ...(this.featureFlagService.isEnableEventsFeature()
                ? ["/event"]
                : []),
            ...(showAboutPage ? ["/about"] : []),
            "/supportive-materials",
            "/privacy-policy",
            "/code-of-conduct",
        ].map((path) => ({ path }));
    }
}

const pageOf = <T>(entries: T[], page: number): T[] =>
    entries.slice((page - 1) * PAGES_PER_SITEMAP, page * PAGES_PER_SITEMAP);

const newest = (entries: Entry[]): string | undefined => {
    const times = entries.flatMap(({ updatedAt }) =>
        updatedAt ? [updatedAt.getTime()] : []
    );
    return times.length
        ? new Date(times.reduce((a, b) => Math.max(a, b))).toISOString()
        : undefined;
};

const uniquePaths = <T extends Entry>(entries: T[]): T[] => [
    ...new Map(entries.map((entry) => [entry.path, entry])).values(),
];
