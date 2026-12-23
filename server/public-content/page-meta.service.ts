import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import localConfig from "../../config/localConfig";
import {
    isSiteLocale,
    DEFAULT_LOCALE,
    localeAlternates,
    localizePath,
    OPEN_GRAPH_LOCALES,
    SITE_LOCALES,
    SiteLocale,
} from "../../lib/locales";
import type { DocumentMeta } from "../../lib/document-meta";
import { getSiteFeatures } from "../../src/utils/siteFeatures";
import { NameSpaceEnum } from "../auth/name-space/schemas/name-space.schema";
import type { BaseRequest } from "../types";
import { PublicContentService } from "./public-content.service";
import { eventPath, personalityPath } from "./public-paths";
import {
    claimJsonLd,
    personJsonLd,
    reviewDescription,
    reviewJsonLd,
} from "./structured-data";

/** 1200x630, for the pages without a picture of their own. */
export const DEFAULT_SHARE_IMAGE = "/images/share-card.png";

/** Next.js page → public path, for the pages that are always the same. */
const STATIC_PAGES: Record<string, string> = {
    "/home-page": "/",
    "/claim-list-page": "/claim",
    "/personality-list": "/personality",
    "/event-page": "/event",
    "/about-page": "/about",
    "/supportive-materials": "/supportive-materials",
    "/privacy-policy-page": "/privacy-policy",
    "/code-of-conduct-page": "/code-of-conduct",
};

type JsonLd = Record<string, unknown>;

interface IndexablePage {
    path: string;
    type?: "website" | "article" | "profile";
    description?: string;
    /** Built once the page's absolute URL is known. */
    jsonLd?: (url: string) => JsonLd;
}

/**
 * Decides what search engines and social networks are told about a page.
 *
 * A page is indexable only when this service recognises it as public content
 * (see PublicContentService). Everything else, such as login, search, another
 * namespace or a hidden review, gets `noindex`: a new page has to opt in.
 */
@Injectable()
export class PageMetaService {
    private readonly logger = new Logger(PageMetaService.name);

    constructor(
        private readonly publicContent: PublicContentService,
        private readonly configService: ConfigService
    ) {}

    async resolve(
        req: Pick<BaseRequest, "params" | "language">,
        page: string,
        props: Record<string, any>
    ): Promise<DocumentMeta | null> {
        const language = isSiteLocale(req.language)
            ? req.language
            : DEFAULT_LOCALE;
        const namespace = req.params?.namespace ?? NameSpaceEnum.Main;
        let indexable: IndexablePage | null = null;
        try {
            indexable =
                namespace === NameSpaceEnum.Main
                    ? await this.describe(page, props, language)
                    : null;
        } catch (error) {
            // A failed lookup must not tell crawlers to drop a public page.
            this.logger.error(`Page metadata failed for ${page}: ${error}`);
            return null;
        }
        return this.build(indexable, language);
    }

    private build(
        page: IndexablePage | null,
        language: SiteLocale
    ): DocumentMeta {
        const origin = this.configService.get<string>("baseUrl") ?? "";
        const image = {
            url: origin + DEFAULT_SHARE_IMAGE,
            alt: "AletheiaFact.org",
        };
        if (!page) {
            return { indexable: false, image };
        }
        const canonical = origin + localizePath(page.path, language);
        return {
            indexable: true,
            canonical,
            alternates: localeAlternates(origin, page.path),
            type: page.type ?? "website",
            locale: OPEN_GRAPH_LOCALES[language],
            alternateLocales: SITE_LOCALES.filter(
                (locale) => locale !== language
            ).map((locale) => OPEN_GRAPH_LOCALES[locale]),
            image,
            description: page.description,
            jsonLd: page.jsonLd?.(canonical),
        };
    }

    private async describe(
        page: string,
        props: Record<string, any>,
        language: SiteLocale
    ): Promise<IndexablePage | null> {
        if (STATIC_PAGES[page]) {
            return { path: STATIC_PAGES[page] };
        }
        const { organization } = getSiteFeatures(localConfig);

        switch (page) {
            case "/claim-review":
            case "/source-review": {
                const isClaim = page === "/claim-review";
                const dataHash = (isClaim ? props.content : props.source)
                    ?.data_hash;
                const review =
                    dataHash &&
                    (await this.publicContent.getReview({
                        dataHash,
                        ...(isClaim && { claimId: String(props.claim._id) }),
                    }));
                return review && Boolean(review.claim) === isClaim
                    ? {
                          path: review.path,
                          type: "article",
                          description: reviewDescription(review, language),
                          jsonLd: (url) =>
                              reviewJsonLd(review, {
                                  url,
                                  language,
                                  organization,
                              }),
                      }
                    : null;
            }
            case "/claim-page":
            case "/debate-page": {
                const claim =
                    props.claim?._id &&
                    (await this.publicContent.getClaim(
                        String(props.claim._id)
                    ));
                return claim
                    ? {
                          path: claim.path,
                          type: "article",
                          jsonLd: (url) =>
                              claimJsonLd(claim, { url, language }),
                      }
                    : null;
            }
            case "/personality-page": {
                const { personality } = props;
                return personality?.slug && !personality.isHidden
                    ? {
                          path: personalityPath(personality.slug),
                          type: "profile",
                          jsonLd: (url) => personJsonLd(personality, { url }),
                      }
                    : null;
            }
            case "/event-view-page":
                return props.event?.slug
                    ? { path: eventPath(props.event.slug), type: "article" }
                    : null;
            default:
                return null;
        }
    }
}
