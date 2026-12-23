/**
 * Checkability classifier: logistic regression over word 1-2-grams plus a
 * few hand-made features, trained offline (scripts in worker/train) on a
 * development month. It runs in microseconds on the CPU, costs nothing per
 * speech and gives the same answer every time, so every sentence of every
 * speech can be scored. It only ever receives the sentence text: no name,
 * party, state or house.
 */
export interface CheckabilityModel {
    version: string;
    threshold: number;
    intercept: number;
    /** term → [idf, weight] */
    terms: Record<string, [number, number]>;
    features: Record<string, number>;
}

const fold = (text: string) =>
    text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Party names and bloc labels are masked so the score cannot lean on them. */
const PARTIES =
    /\b(?:PT|PL|PP|PSD|MDB|PSDB|PDT|PSB|PSOL|REDE|NOVO|PV|PCdoB|PC do B|Avante|Cidadania|Podemos|Solidariedade|Republicanos|União Brasil|União|PRD|PROS|PSC|PTB|Patriota|DEM|PSL)\b/g;

export function tokenize(sentence: string): string[] {
    const masked = fold(sentence.replace(PARTIES, " xpartido "))
        .replace(/r\$\s*/g, " xreais ")
        .replace(/\d+(?:[.,]\d+)*\s*%/g, " xpct ")
        .replace(/\b(?:19|20)\d{2}\b/g, " xano ")
        .replace(/\d+(?:[.,]\d+)*/g, " xnum ");
    return masked.match(/[a-z]{2,}/g) ?? [];
}

const test = (pattern: RegExp, text: string) => (pattern.test(text) ? 1 : 0);

export function handFeatures(sentence: string): Record<string, number> {
    const text = fold(sentence);
    const words = text.match(/[a-z0-9]+/g) ?? [];
    return {
        number: test(/\d/, text),
        percent: test(/\d\s*%|por cento/, text),
        money: test(/r\$|\b(?:mil|milh|bilh|trilh)\w* de reais/, text),
        magnitude: test(/\b(?:mil|milhao|milhoes|bilhao|bilhoes|trilhao|trilhoes)\b/, text),
        year: test(/\b(?:19|20)\d{2}\b/, text),
        comparison: test(/\b(?:maior|menor|mais|menos) (?:do )?que\b|\b(?:aument|cresc|caiu|cair|reduz|dobr|triplic|recorde)\w*/, text),
        superlative: test(/\b(?:primeir[oa]|unic[oa]|maior|menor|pior|melhor) .{0,30}\b(?:do|da|no|na) (?:brasil|mundo|pais|historia|estado)\b/, text),
        source: test(/\b(?:segundo|de acordo com|conforme|dados d[aeo]|ibge|ipea|datafolha|tcu|cgu|inep|pesquisa|relatorio)\b/, text),
        law: test(/\b(?:lei|pec|pl|decreto|medida provisoria|artigo|constituicao)\b/, text),
        past: test(/\b\w+(?:ou|aram|eram|iram|eu|iu)\b/, text),
        firstPerson: test(/\b(?:eu|quero|queria|gostaria|peco|agradeco|parabenizo|cumprimento|saudo|acredito|acho|espero|registro)\b/, text),
        hedge: test(/\b(?:precisamos|devemos|temos que|tem que|deve|deveria|vamos|vai|vao|sera|serao)\b/, text),
        question: test(/\?\s*["”)]*$/, sentence),
        exclamation: test(/!\s*["”)]*$/, sentence),
        vocative: test(/^\s*(?:sr|sra|srs|sras|senhor|senhora|senhores|presidente|obrigad|muito obrigad|bom dia|boa tarde|boa noite)\b/, text),
        short: words.length < 7 ? 1 : 0,
        length: Math.min(words.length, 60) / 60,
    };
}

export function terms(sentence: string): string[] {
    const tokens = tokenize(sentence);
    return [
        ...tokens,
        ...tokens.slice(1).map((token, i) => `${tokens[i]} ${token}`),
    ];
}

export function scoreSentence(
    sentence: string,
    model: CheckabilityModel
): number {
    const counts = new Map<string, number>();
    for (const term of terms(sentence)) {
        if (model.terms[term]) counts.set(term, (counts.get(term) ?? 0) + 1);
    }
    let norm = 0;
    let sum = 0;
    for (const [term, count] of counts) {
        const [idf, weight] = model.terms[term];
        const value = (1 + Math.log(count)) * idf;
        norm += value * value;
        sum += value * weight;
    }
    let logit = model.intercept + (norm ? sum / Math.sqrt(norm) : 0);
    for (const [name, value] of Object.entries(handFeatures(sentence))) {
        logit += value * (model.features[name] ?? 0);
    }
    return 1 / (1 + Math.exp(-logit));
}
