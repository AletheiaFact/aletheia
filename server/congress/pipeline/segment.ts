/**
 * Splits a stenographic transcript into the speaker's own paragraphs and
 * sentences. The claim parser uses an English library that breaks on
 * "Sr. Presidente", "art. 5" and "R$ 1.200,50", so the congress pipeline
 * segments Portuguese itself and hands the claim ready-made sentences.
 */

const ABBREVIATIONS = new Set(
    (
        "sr sra srs sras srta dr dra drs dras prof profa profs exmo exma exmos exmas ilmo ilma " +
        "v ex exa exas exª sª s exc mm rev pe d dom sen dep vereador gov min des cel cap gen maj ten sgt alm brig " +
        "art arts inc al cap caps n nº no nos num fl fls p pág págs pg pp vol ed obs cf op cit " +
        "av r tel cia ltda etc jr fr st sto sta eng arq adv tb aprox máx mín séc vs km kg"
    ).split(" ")
);
// Abbreviations that also end sentences.
const MAY_END = new Set(["etc", "ltda", "cia", "km", "kg", "exa", "exas"]);

const HEADER =
    /(?:^|\n|\s)((?:O|A)\s+SRA?\.\s+[^\n]{2,220}?(?:\([^()\n]{0,400}(?:\([^()\n]*\)[^()\n]*)*\))?\s*[-–—]\s)/gu;
const ASIDE =
    /\((?:Pausa|Palmas|Risos|Apupos|Manifestaç|Muito bem|Desligamento|O microfone|Soa a campainha|Intervenç|Inaudível|Ininteligível|Tumulto|Fora do microfone|Interrupç|Não identificado|Exibição|Exibe|Procede|Executa|É entoad|Canta|Segue-se|Texto)[^()]*(?:\)\.?|$)/giu;

const fold = (text: string) =>
    text
        .normalize("NFD")
        .replace(/\p{M}/gu, "")
        .toUpperCase();

/** Name tokens long enough to tell people apart. */
const nameTokens = (name: string) =>
    fold(name)
        .replace(/[^A-Z\s]/g, " ")
        .split(/\s+/)
        .filter((token) => token.length > 2 && !["DOS", "DAS"].includes(token));

/**
 * Keeps only the turns whose header names the speaker. A transcript often
 * includes the chair's words and other members' interjections, and those
 * must never be attributed to the speaker. Text before the first header is
 * the speaker's only when the transcript has no header at all, because the
 * houses publish one record per speaker.
 */
export function speakerTurns(transcript: string, speaker: string): string {
    const text = transcript.replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ");
    const headers = [...text.matchAll(HEADER)];
    if (!headers.length) return text;
    let wanted = nameTokens(speaker);
    const matches = (heading: string) => {
        const found = nameTokens(heading);
        const hits = wanted.filter((token) => found.includes(token)).length;
        return wanted.length > 0 && hits >= Math.min(2, wanted.length);
    };
    if (!headers.some((match) => matches(match[1]))) {
        // Members change their parliamentary name while old transcripts keep
        // the former one. The record is still theirs, so the first speaker
        // who is not the chair is them.
        const own = headers.find((match) => !/PRESIDENTE/.test(match[1]));
        if (!own) return "";
        wanted = nameTokens(own[1].replace(/\([\s\S]*$/, "").replace(/^[OA]\s+SRA?\.\s+/, ""));
    }
    const kept: string[] = [];
    headers.forEach((match, i) => {
        const start = match.index! + match[0].length;
        const end = headers[i + 1]?.index ?? text.length;
        if (matches(match[1])) {
            kept.push(text.slice(start, end));
        }
    });
    return kept.join("\n");
}

function isBreak(text: string, at: number): boolean {
    const mark = text[at];
    const rest = text.slice(at + 1);
    const next = rest.match(/^["”’»)\]]*\s+["“‘«([—–-]*\s*(\S)/u);
    if (!next) return /^["”’»)\]]*\s*$/u.test(rest);
    const opensSentence = /[\p{Lu}\p{N}]/u.test(next[1]);
    if (mark !== ".") return opensSentence;
    if (!opensSentence) return false;
    const word = text.slice(0, at).match(/([\p{L}ªº]+)$/u)?.[1] ?? "";
    const lower = word.toLowerCase();
    if (/^\p{Lu}$/u.test(word)) return false; // initials: "J. Silva", "V. Exa."
    if (!ABBREVIATIONS.has(lower)) return true;
    // "etc." and units close a sentence before a capitalised word; titles
    // and "art." never do, since a name or number follows them.
    return MAY_END.has(lower);
}

export function splitSentences(paragraph: string): string[] {
    const text = paragraph.replace(/\s+/g, " ").trim();
    const sentences: string[] = [];
    let from = 0;
    for (let at = 0; at < text.length; at++) {
        if (!".!?…".includes(text[at])) continue;
        while (at + 1 < text.length && ".!?…".includes(text[at + 1])) at++;
        if (!isBreak(text, at)) continue;
        while (at + 1 < text.length && /["”’»)\]]/u.test(text[at + 1])) at++;
        sentences.push(text.slice(from, at + 1).trim());
        from = at + 1;
    }
    const tail = text.slice(from).trim();
    if (tail) sentences.push(tail);
    return sentences.filter((sentence) => /\p{L}/u.test(sentence));
}

/** Transcript → paragraphs of sentences, speaker's words only. */
export function segmentSpeech(transcript: string, speaker: string): string[][] {
    return speakerTurns(transcript, speaker)
        .replace(ASIDE, " ")
        .split(/\n+/)
        .map(splitSentences)
        .filter((sentences) => sentences.length > 0);
}
