import { createHash } from "crypto";
import type {
    House,
    MemberRecord,
    PartyBalanceRow,
    SpeechRecord,
} from "../pipeline/types";

/** Driver-free rules of the congress pipeline. */

export const CONGRESS_TIME_ZONE = "America/Sao_Paulo";

const IN_HOUSE: Record<House, string> = {
    camara: "na Câmara",
    senado: "no Senado",
};

/** "Discurso de Fulana na Câmara em 12/11/2026, 14h32" */
export function speechTitle(speech: {
    house: House;
    memberName: string;
    startedAt: Date;
}): string {
    const parts = Object.fromEntries(
        new Intl.DateTimeFormat("pt-BR", {
            timeZone: CONGRESS_TIME_ZONE,
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            hourCycle: "h23",
        })
            .formatToParts(speech.startedAt)
            .map(({ type, value }) => [type, value])
    );
    return (
        `Discurso de ${speech.memberName} ${IN_HOUSE[speech.house]} em ` +
        `${parts.day}/${parts.month}/${parts.year}, ${parts.hour}h${parts.minute}`
    );
}

const sha256 = (value: unknown) =>
    createHash("sha256").update(JSON.stringify(value)).digest("hex");

/** Changes when the text or the version that segmented it changes. */
export const contentHash = (speech: SpeechRecord) =>
    sha256([speech.pipelineVersion, speech.paragraphs]);

/**
 * Changes when anything about the speech changes, except `publishedAt`:
 * that is when the worker first saw it, so a later run may send another time.
 */
export const recordHash = (speech: SpeechRecord) =>
    sha256([
        contentHash(speech),
        speech.sentences.map((s) => [s.index, s.score, s.checkable]),
        speech.memberExternalId,
        speech.memberName,
        speech.party,
        speech.state,
        speech.startedAt,
        speech.sessionType ?? null,
        speech.sourceUrl,
    ]);

/** Only a match on the house's own id, or a person's choice, links by itself. */
export const isTrustedMatch = (member: MemberRecord): boolean =>
    member.wikidataMatch === "house-id" || member.wikidataMatch === "manual";

export function partyBalance(
    parties: {
        party: string;
        speeches: number;
        checkable: number;
        selected: number;
    }[]
): PartyBalanceRow[] {
    const sum = (key: "speeches" | "selected") =>
        parties.reduce((total, row) => total + row[key], 0);
    const speeches = sum("speeches");
    const selected = sum("selected");
    return parties
        .map((row) => {
            const speechShare = speeches ? row.speeches / speeches : 0;
            const selectedShare = selected ? row.selected / selected : 0;
            return {
                party: row.party,
                speeches: row.speeches,
                speechShare,
                checkable: row.checkable,
                selected: row.selected,
                selectedShare,
                // Nothing selected yet is not a gap.
                gap: selected ? selectedShare - speechShare : 0,
            };
        })
        .sort(
            (a, b) =>
                b.speeches - a.speeches || a.party.localeCompare(b.party, "pt")
        );
}

const IS_DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Bound of a date range. A day without a time is a day in Brasília (no
 * daylight saving since 2019), and `to` includes all of it.
 */
export function rangeBound(value: string, side: "from" | "to"): Date {
    if (!IS_DAY.test(value)) return new Date(value);
    return new Date(
        `${value}T${side === "from" ? "00:00:00.000" : "23:59:59.999"}-03:00`
    );
}
