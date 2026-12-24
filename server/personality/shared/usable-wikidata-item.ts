import type { Logger } from "@nestjs/common";
import type { WikidataService } from "../../wikidata/wikidata.service";
import { toError } from "../../util/error-handling";
import {
    deriveSlug,
    WikidataCreationStatus,
    wikidataCreationError,
    wikidataUnavailableError,
} from "./personality.rules";

/**
 * Fetches a Wikidata item and returns its data if it can back a personality,
 * whoever holds it: each backend checks that the id is free. Throws 400
 * (deleted, not an allowed type, no label) or 503 (Wikidata unavailable:
 * never create unchecked). The check bypasses the cache so a stale entry
 * cannot let a deleted item through.
 */
export async function fetchUsableItem(
    wikidata: Pick<WikidataService, "checkItem">,
    wikidataId: string,
    logger: Pick<Logger, "error">
) {
    let checked: Awaited<ReturnType<WikidataService["checkItem"]>>;
    try {
        checked = await wikidata.checkItem(wikidataId, "pt", { fresh: true });
    } catch (error) {
        logger.error(
            `Wikidata check failed for ${wikidataId}: ${toError(error).message}`
        );
        throw wikidataUnavailableError();
    }
    let status: WikidataCreationStatus = checked.status;
    // A label with only non-Latin characters (Hebrew, Han...) has an empty
    // slug, so it cannot back a personality either.
    if (status === "ok" && !deriveSlug(checked.props.name ?? "")) {
        status = "no_label";
    }
    const error = wikidataCreationError(status);
    if (error) throw error;
    return checked.props;
}
