import { BadRequestException } from "@nestjs/common";

/**
 * What the parser gets for a claim. `segmentedContent` (paragraphs of
 * sentences) is only set by server code that splits the text itself. The
 * request DTOs are strict, so it cannot come from a client, and an array in
 * `content`, which the DTOs do not type, must not be taken for it.
 */
export function parserInput(claim: Record<string, any>): string | string[][] {
    if (claim.segmentedContent) {
        return claim.segmentedContent;
    }
    if (Array.isArray(claim.content)) {
        throw new BadRequestException("content must be text, not a list");
    }
    return claim.content;
}
