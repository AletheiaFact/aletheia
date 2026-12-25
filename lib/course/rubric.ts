import { ClassificationKey } from "../classification";
import { CheckDraft, CheckSubmission } from "./check";

/**
 * What automatic feedback looks at. The Manual de Checagem (2024) has no
 * grading rubric, so every criterion says where it comes from: a page of the
 * Manual, or a working rule of this course that the Manual does not state.
 */
export type CriterionBasis =
    | { from: "manual"; page: number }
    | { from: "course" };

export type CriterionId =
    | "questions"
    | "answers"
    | "sources"
    | "evidence-link"
    | "method"
    | "calculation"
    | "label"
    | "summary"
    | "neutrality"
    | "own-work";

export interface Criterion {
    id: CriterionId;
    title: string;
    basis: CriterionBasis;
    /** A blocking criterion that is missing means the check is not ready. */
    blocking: boolean;
    /** What a reader of the check should find. Also given to the judge. */
    expectation: string;
}

export const CRITERIA: readonly Criterion[] = [
    {
        id: "questions",
        title: "Perguntas norteadoras",
        basis: { from: "manual", page: 12 },
        blocking: true,
        expectation:
            "Perguntas que uma evidência possa responder: objetivas (quem, onde, quando), qualitativas ou quantitativas, ligadas à frase checada.",
    },
    {
        id: "answers",
        title: "O relatório responde às perguntas",
        basis: { from: "manual", page: 14 },
        blocking: true,
        expectation:
            "O relatório descreve o que foi encontrado e responde a cada pergunta norteadora, explicando como se chegou à conclusão.",
    },
    {
        id: "sources",
        title: "Fontes adequadas",
        basis: { from: "manual", page: 17 },
        blocking: true,
        expectation:
            "Fontes adequadas ao que se afirma: banco de dados ou documento oficial para números e atos; notícia serve para achar a fonte original, não no lugar dela.",
    },
    {
        id: "evidence-link",
        title: "Cada dado tem sua fonte",
        basis: { from: "manual", page: 4 },
        blocking: true,
        expectation:
            "Os números, datas e nomes que sustentam a conclusão estão ligados à fonte que os mostra.",
    },
    {
        id: "method",
        title: "Outra pessoa consegue repetir",
        basis: { from: "manual", page: 14 },
        blocking: false,
        expectation:
            "O método diz quais bases ou documentos foram consultados, com quais filtros (período, lugar, indicador), e o que não pôde ser acessado.",
    },
    {
        id: "calculation",
        title: "A conta do exagero",
        basis: { from: "manual", page: 22 },
        blocking: true,
        expectation:
            "Para a etiqueta Exagerado, a distorção é de 10% ou mais e a conta aparece no relatório.",
    },
    {
        id: "label",
        title: "A etiqueta combina com as evidências",
        basis: { from: "manual", page: 21 },
        blocking: true,
        expectation:
            "A etiqueta segue a definição do Manual para o que o relatório mostra.",
    },
    {
        id: "summary",
        title: "O resumo se sustenta sozinho",
        basis: { from: "manual", page: 13 },
        blocking: false,
        expectation:
            "Quem lê só o resumo entende o que foi dito, o que as evidências mostram e a mesma conclusão da etiqueta.",
    },
    {
        id: "neutrality",
        title: "Sem opinião sobre quem falou",
        basis: { from: "manual", page: 3 },
        blocking: true,
        expectation:
            "O texto informa sem opinar, sem juízo de valor e sem enquadramento partidário; seria igual para qualquer outra pessoa.",
    },
    {
        id: "own-work",
        title: "Vai além do rascunho sugerido",
        basis: { from: "course" },
        blocking: true,
        expectation:
            "As perguntas e o texto são do estudante, não uma cópia do rascunho oferecido pela plataforma.",
    },
];

export type CriterionLevel = "met" | "partial" | "missing" | "not-evaluated";

export interface CriterionResult {
    id: CriterionId;
    level: CriterionLevel;
    /** What to do next, addressed to the student. Never gives the answer. */
    message: string;
    /** Exact words of the check that the result is about. */
    quote: string | null;
    by: "rules" | "judge";
}

export type FeedbackOutcome = "ready" | "revise" | "incomplete";

export interface Feedback {
    results: CriterionResult[];
    /**
     * `incomplete` means a blocking criterion could not be judged (for
     * instance no language model is configured), so nobody should read the
     * feedback as an approval.
     */
    outcome: FeedbackOutcome;
}

export interface FeedbackInput {
    sentence: string;
    check: CheckSubmission;
    draftedQuestions?: string[];
}

const NUMBER = /\d+(?:[.,]\d+)*/g;

const normalise = (text: string) =>
    text
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/\s+/g, " ")
        .trim();

const words = (text: string) =>
    normalise(text)
        .split(/[^a-z0-9]+/)
        .filter(Boolean);

/**
 * Words that judge a person instead of describing evidence. Kept short on
 * purpose: a false alarm here costs the student's trust.
 */
const JUDGEMENT =
    /\b(mentiros[oa]s?|mentiu|mente descaradamente|corrupt[oa]s?|incompetentes?|vergonhos[oa]s?|absurd[oa]s?|ridicul[oa]s?|demagog[oa]s?|hipocritas?|safad[oa]s?|picaretas?|infelizmente|felizmente|na minha opiniao|eu acho|eu acredito)\b/;

/** A quoted passage reports what someone else said; it is not the student's opinion. */
const withoutQuotations = (text: string) =>
    text.replace(/[“"][^”"]*[”"]/g, (match) => " ".repeat(match.length));

const PERCENT = /\d+(?:[.,]\d+)?\s*(?:%|por cento)/;

const NUMERIC_LABELS: ClassificationKey[] = ["exaggerated"];

const result = (
    id: CriterionId,
    level: CriterionLevel,
    message: string,
    quote: string | null = null
): CriterionResult => ({ id, level, message, quote, by: "rules" });

/** Left to the judge or to a person: rules saw no problem but prove nothing. */
const open = (id: CriterionId, message: string) =>
    result(id, "not-evaluated", message);

function findOriginal(text: string, pattern: RegExp): string | null {
    // Accent-stripping keeps string length for precomposed Portuguese text.
    const plain = text
        .normalize("NFC")
        .split("")
        .map((char) =>
            char
                .normalize("NFD")
                .replace(/[\u0300-\u036f]/g, "")
                .toLowerCase()
        )
        .join("");
    const match = pattern.exec(plain);
    return match
        ? text
              .normalize("NFC")
              .slice(match.index, match.index + match[0].length)
        : null;
}

type Rule = (input: FeedbackInput) => CriterionResult;

const RULES: Record<CriterionId, Rule> = {
    questions: ({ check }) => {
        const notQuestion = check.questions.find(
            (question) => !question.trim().endsWith("?")
        );
        if (notQuestion) {
            return result(
                "questions",
                "partial",
                "Escreva cada item como uma pergunta que uma evidência possa responder.",
                notQuestion
            );
        }
        if (check.questions.length < 2) {
            return result(
                "questions",
                "partial",
                "Uma pergunta só costuma deixar parte da frase sem checar. O que mais precisa ser verdade para a frase estar certa?",
                check.questions[0]
            );
        }
        return open("questions", "As perguntas têm a forma esperada.");
    },
    answers: ({ check }) => {
        if (words(check.report).length < 30) {
            return result(
                "answers",
                "missing",
                "O relatório ainda está curto demais para responder às perguntas. Conte o que cada fonte mostrou.",
                check.report.slice(0, 200)
            );
        }
        return open(
            "answers",
            "Falta conferir se cada pergunta foi respondida."
        );
    },
    sources: ({ check }) => {
        if (check.sources.length === 0) {
            return result(
                "sources",
                "missing",
                "Nenhuma fonte foi ligada ao texto. Sem fonte, ninguém consegue conferir."
            );
        }
        if (check.sources.every((source) => source.kind === "news")) {
            return result(
                "sources",
                "partial",
                "Todas as fontes são notícias. Use-as para chegar ao documento ou à base de dados original e cite o original.",
                check.sources[0].quotedText
            );
        }
        return open("sources", "Há fontes que não são só notícia.");
    },
    "evidence-link": ({ check }) => {
        const broken = check.sources.find(
            (source) => !check[source.field].includes(source.quotedText)
        );
        if (broken) {
            return result(
                "evidence-link",
                "partial",
                "Uma fonte está ligada a um trecho que não aparece mais no texto. Ligue-a de novo ao trecho certo.",
                broken.quotedText
            );
        }
        const numbers = check.report.match(NUMBER) ?? [];
        const linked = check.sources.filter(
            (source) => source.field === "report"
        );
        if (numbers.length > 0 && linked.length === 0) {
            return result(
                "evidence-link",
                "missing",
                "O relatório cita números, mas nenhuma fonte está ligada a ele.",
                numbers[0]
            );
        }
        return open(
            "evidence-link",
            "As fontes estão ligadas a trechos que existem no texto."
        );
    },
    method: ({ check }) =>
        words(check.verification).length < 12
            ? result(
                  "method",
                  "partial",
                  "Diga quais bases ou documentos você abriu e com quais filtros, para outra pessoa repetir o caminho.",
                  check.verification
              )
            : open("method", "O método tem tamanho suficiente para ser lido."),
    calculation: ({ check }) => {
        if (!NUMERIC_LABELS.includes(check.classification)) {
            return result(
                "calculation",
                "met",
                "Esta etiqueta não pede a conta dos 10%."
            );
        }
        return PERCENT.test(check.report)
            ? open("calculation", "O relatório traz uma porcentagem.")
            : result(
                  "calculation",
                  "missing",
                  "Para usar Exagerado, mostre no relatório a conta entre o número dito e o número real. O Manual pede 10% ou mais."
              );
    },
    label: ({ check, sentence }) => {
        if (
            check.classification === "not-fact" &&
            (sentence.match(NUMBER) ?? []).length > 0
        ) {
            return result(
                "label",
                "partial",
                "A frase traz um número. Mesmo com opinião junto, há algo nela que dá para checar. O que o Manual chama de Não é fato (p. 21)?",
                (sentence.match(NUMBER) as string[])[0]
            );
        }
        return open(
            "label",
            "Falta comparar a etiqueta com a definição do Manual."
        );
    },
    summary: ({ check }) =>
        words(check.summary).length < 12
            ? result(
                  "summary",
                  "partial",
                  "Diga no resumo o que foi afirmado, o que as evidências mostram e a que conclusão isso leva.",
                  check.summary
              )
            : open("summary", "O resumo tem tamanho suficiente."),
    neutrality: ({ check }) => {
        for (const text of [check.summary, check.report, check.verification]) {
            const quote = findOriginal(withoutQuotations(text), JUDGEMENT);
            if (quote) {
                return result(
                    "neutrality",
                    "missing",
                    "Este trecho opina em vez de informar. Troque-o pelo que a evidência mostra.",
                    quote
                );
            }
        }
        return open("neutrality", "Nenhuma palavra de julgamento conhecida.");
    },
    "own-work": ({ check, draftedQuestions = [] }) => {
        const drafted = new Set(draftedQuestions.map(normalise));
        const own = check.questions.filter(
            (question) => !drafted.has(normalise(question))
        );
        if (drafted.size > 0 && own.length === 0) {
            return result(
                "own-work",
                "partial",
                "Todas as perguntas vieram do rascunho sugerido. Acrescente ao menos uma sua, depois de ouvir ou ler o trecho.",
                check.questions[0]
            );
        }
        return result("own-work", "met", "Há perguntas suas na checagem.");
    },
};

export function evaluateByRules(input: FeedbackInput): CriterionResult[] {
    return CRITERIA.map(({ id }) => RULES[id](input));
}

const SEVERITY: Record<CriterionLevel, number> = {
    "not-evaluated": -1,
    met: 0,
    partial: 1,
    missing: 2,
};

/**
 * A problem the rules can prove always stands; the judge can add problems
 * and settle what the rules left open, never erase one.
 */
export function mergeFeedback(
    rules: CriterionResult[],
    judge: CriterionResult[] = []
): Feedback {
    const results = rules.map((rule) => {
        const judged = judge.find((item) => item.id === rule.id);
        return judged && SEVERITY[judged.level] > SEVERITY[rule.level]
            ? judged
            : rule;
    });
    const blocking = results.filter(
        (item) =>
            CRITERIA.find((criterion) => criterion.id === item.id)?.blocking
    );
    const hasProblem =
        blocking.some((item) => SEVERITY[item.level] > 0) ||
        results.some((item) => item.level === "missing");
    const outcome: FeedbackOutcome = hasProblem
        ? "revise"
        : blocking.some((item) => item.level === "not-evaluated")
        ? "incomplete"
        : "ready";
    return { results, outcome };
}

/** What is still empty, so a draft can be saved but not sent. */
export function missingFields(draft: CheckDraft): (keyof CheckDraft)[] {
    return (
        [
            ["questions", draft.questions.some((item) => item.trim())],
            ["report", draft.report.trim()],
            ["verification", draft.verification.trim()],
            ["summary", draft.summary.trim()],
            ["classification", draft.classification],
        ] as const
    )
        .filter(([, value]) => !value)
        .map(([field]) => field);
}
