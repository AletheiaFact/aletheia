import type { Logger } from "@nestjs/common";
import { toError } from "../util/error-handling";

/**
 * The Wikidata fields that have a value. A deleted item answers with every
 * field undefined, and must not blank the ones we store. Mongo hands the
 * same fields back from its cache as null.
 */
export function definedWikidataFields(
    extract: object
): Record<string, unknown> {
    return Object.fromEntries(
        Object.entries(extract).filter(([, value]) => value != null)
    );
}

/**
 * What Wikidata adds to a personality (label, image, Wikipedia link). A
 * personality in our database (it has an `_id`) stays visible with its stored
 * fields when the item is deleted, changes type, or Wikidata is down. A
 * search suggestion is a Wikidata entity only, so then it is `null`: drop it.
 */
export async function personalityWikidataFields(
    personality: { _id?: unknown; wikidata?: string | null },
    fetchProperties: (wikidataId: string) => Promise<any>,
    logger: Logger
): Promise<Record<string, unknown> | null> {
    if (!personality.wikidata) return {};
    const withoutData = personality._id ? {} : null;
    try {
        const extract = await fetchProperties(personality.wikidata);
        if (extract.isAllowedProp !== false) {
            return definedWikidataFields(extract);
        }
        if (personality._id) {
            logger.warn(
                `Personality ${personality._id}: wikidata entity ${personality.wikidata} is not an allowed type; showing it without Wikidata data`
            );
        }
    } catch (error) {
        logger.error(
            `Wikidata fetch failed for personality ${personality._id} ` +
                `(wikidataId: ${personality.wikidata}): ${
                    toError(error).message
                }`
        );
    }
    return withoutData;
}
