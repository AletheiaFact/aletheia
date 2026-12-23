import { z } from "zod";
import {
    INSTITUTIONAL_PAGES,
    INSTITUTIONAL_PAGE_IDS,
    InstitutionalPageId,
} from "../../../lib/institutional-pages";

// The props the view controller passes to src/pages/institutional-page.tsx
export const InstitutionalPagePropsSchema = z.object({
    page: z.enum(INSTITUTIONAL_PAGE_IDS),
});

export type InstitutionalWidgetId =
    | "classificationScale"
    | "contactEmail"
    | "correctionRequest"
    | "legalIdentity"
    | "governance"
    | "fundingByYear"
    | "donate";

// `key` and `keys` are locale keys inside the page's namespace. `links` are
// the hrefs of the <0>, <1>… tags of the paragraph, in order.
export type InstitutionalBlock =
    | { type: "paragraph"; key: string; links?: string[] }
    | { type: "list"; keys: string[] }
    | { type: "widget"; widget: InstitutionalWidgetId };

export interface InstitutionalSection {
    // The section title is the locale key `<id>.title`
    id: string;
    blocks: InstitutionalBlock[];
}

export interface InstitutionalContent {
    // Locale namespace: public/locales/<lang>/<namespace>.json
    namespace: string;
    sections: InstitutionalSection[];
}

const CODE_OF_CONDUCT = "/code-of-conduct";
const MANUAL =
    "https://aletheiafact-supportive-materials.s3.amazonaws.com/Manual+de+Checagem.pdf";
const REPOSITORY = "https://github.com/AletheiaFact/aletheia";

const paragraph = (key: string, links?: string[]): InstitutionalBlock => ({
    type: "paragraph",
    key,
    ...(links && { links }),
});
const list = (...keys: string[]): InstitutionalBlock => ({
    type: "list",
    keys,
});
const widget = (id: InstitutionalWidgetId): InstitutionalBlock => ({
    type: "widget",
    widget: id,
});

export const institutionalContent: Record<
    InstitutionalPageId,
    InstitutionalContent
> = {
    methodology: {
        namespace: "methodology",
        sections: [
            { id: "scope", blocks: [paragraph("scope.claims"),
                    paragraph("scope.notCheckable")] },
            {
                id: "selection",
                blocks: [
                    paragraph("selection.criteria", [CODE_OF_CONDUCT]),
                    paragraph("selection.channels"),
                    paragraph("selection.monitoringPending"),
                    paragraph("selection.triage"),
                    paragraph("selection.pending"),
                ],
            },
            {
                id: "research",
                blocks: [
                    paragraph("research.report"),
                    list(
                        "research.questions",
                        "research.findings",
                        "research.method",
                        "research.summary",
                        "research.sources"
                    ),
                    paragraph("research.sourceTypes", [MANUAL]),
                    paragraph("research.reply", [CODE_OF_CONDUCT]),
                    paragraph("research.replyPending"),
                    paragraph("research.replyOrderPending"),
                    paragraph("research.published"),
                ],
            },
            {
                id: "review",
                blocks: [
                    paragraph("review.workflow"),
                    list(
                        "review.factChecker",
                        "review.crossChecker",
                        "review.reviewer"
                    ),
                    paragraph("review.publication"),
                    paragraph("review.separation"),
                    paragraph("review.crossCheckChoice"),
                    paragraph("review.crossCheckPending"),
                    paragraph("review.volunteers", [CODE_OF_CONDUCT]),
                    paragraph("review.paidPending"),
                    paragraph("review.history"),
                ],
            },
            {
                id: "ratings",
                blocks: [
                    paragraph("ratings.choice"),
                    paragraph("ratings.scale", [MANUAL]),
                    widget("classificationScale"),
                    paragraph("ratings.misleadingPending"),
                    paragraph("ratings.otherScales"),
                ],
            },
            {
                id: "nonPartisanship",
                blocks: [
                    paragraph("nonPartisanship.commitment", [CODE_OF_CONDUCT]),
                    paragraph("nonPartisanship.sameStandard"),
                    paragraph("nonPartisanship.pending"),
                ],
            },
            {
                id: "ai",
                blocks: [
                    paragraph("ai.support"),
                    paragraph("ai.agents"),
                    paragraph("ai.pending"),
                ],
            },
            {
                id: "sendClaim",
                blocks: [
                    paragraph("sendClaim.assistant"),
                    paragraph("sendClaim.channelsPending"),
                    paragraph("sendClaim.requests", ["/verification-request"]),
                    paragraph("sendClaim.email"),
                    widget("contactEmail"),
                ],
            },
            {
                id: "corrections",
                blocks: [
                    paragraph("corrections.link", [
                        INSTITUTIONAL_PAGES["corrections-policy"],
                    ]),
                ],
            },
        ],
    },
    "corrections-policy": {
        namespace: "correctionsPolicy",
        sections: [
            {
                id: "request",
                blocks: [
                    paragraph("request.how"),
                    list("request.address", "request.error", "request.evidence"),
                    widget("correctionRequest"),
                    paragraph("request.deadlinePending"),
                ],
            },
            {
                id: "commitment",
                blocks: [
                    paragraph("commitment.codeOfConduct", [CODE_OF_CONDUCT]),
                    paragraph("commitment.committeePending"),
                ],
            },
            {
                id: "today",
                blocks: [
                    paragraph("today.final"),
                    list("today.hide", "today.delete", "today.claimText"),
                    paragraph("today.history"),
                    paragraph("today.gap"),
                    paragraph("today.markingPending"),
                ],
            },
            {
                id: "escalation",
                blocks: [paragraph("escalation.pending")],
            },
        ],
    },
    "funding-transparency": {
        namespace: "fundingTransparency",
        sections: [
            {
                id: "identity",
                blocks: [
                    paragraph("identity.nonProfit"),
                    paragraph("identity.paidPending"),
                    widget("legalIdentity"),
                ],
            },
            {
                id: "governance",
                blocks: [
                    paragraph("governance.volunteers"),
                    widget("governance"),
                ],
            },
            {
                id: "funding",
                blocks: [
                    paragraph("funding.donations"),
                    paragraph("funding.table"),
                    widget("fundingByYear"),
                    paragraph("funding.incomePending"),
                    paragraph("funding.crowdfundingPending"),
                ],
            },
            {
                id: "independence",
                blocks: [
                    paragraph("independence.verdicts", [CODE_OF_CONDUCT]),
                    paragraph("independence.logos"),
                ],
            },
            {
                id: "licences",
                blocks: [
                    paragraph("licences.code", [
                        REPOSITORY,
                        `${REPOSITORY}/blob/stage/LICENSE`,
                    ]),
                    paragraph("licences.content", [
                        "https://creativecommons.org/licenses/by-sa/4.0/",
                    ]),
                ],
            },
            {
                id: "donate",
                blocks: [paragraph("donate.how"), widget("donate")],
            },
            {
                id: "contact",
                blocks: [paragraph("contact.questions"), widget("contactEmail")],
            },
        ],
    },
};

/** Every locale key a page reads, so a spec can check both languages. */
export function contentKeys({ sections }: InstitutionalContent): string[] {
    return [
        "title",
        "lead",
        ...sections.flatMap(({ id, blocks }) => [
            `${id}.title`,
            ...blocks.flatMap((block) => {
                if (block.type === "paragraph") return [block.key];
                if (block.type === "list") return block.keys;
                return [];
            }),
        ]),
    ];
}

export type TextSegment =
    | { type: "text"; text: string }
    | { type: "pending"; what: string; from?: string };

const PENDING_MARKER = /\[\[NEEDS:\s*([\s\S]+?)\]\]/g;
const FROM_SEPARATOR = ", from ";

/**
 * Splits a locale string on its `[[NEEDS: what, from whom]]` markers: text
 * the organisation has not decided or supplied yet. The page shows `what` as
 * "to be published" and never the marker itself.
 */
export function splitPending(text: string): TextSegment[] {
    const segments: TextSegment[] = [];
    let cursor = 0;
    for (const match of text.matchAll(PENDING_MARKER)) {
        if (match.index > cursor) {
            segments.push({
                type: "text",
                text: text.slice(cursor, match.index),
            });
        }
        const body = match[1].trim();
        const separator = body.lastIndexOf(FROM_SEPARATOR);
        segments.push(
            separator === -1
                ? { type: "pending", what: body }
                : {
                      type: "pending",
                      what: body.slice(0, separator).trim(),
                      from: body.slice(separator + FROM_SEPARATOR.length).trim(),
                  }
        );
        cursor = match.index + match[0].length;
    }
    if (cursor < text.length) {
        segments.push({ type: "text", text: text.slice(cursor) });
    }
    return segments;
}
