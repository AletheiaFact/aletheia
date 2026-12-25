/**
 * The 40-hour course. Hours are a fixed workload credited when the evidence
 * exists, never time spent on a page.
 *
 * `community` marks work done directly with people outside the university.
 * Resolução CNE/CES 7/2018, art. 7, asks for that; whether the other hours
 * also count is decided by each institution, so the two are always reported
 * separately.
 */
export type ActivityKind =
    | "guided-check"
    | "quiz"
    | "sentence-selection"
    | "research-plan"
    | "council-check"
    | "revision"
    | "cross-check"
    | "community";

export interface Activity {
    id: string;
    module: number;
    title: string;
    kind: ActivityKind;
    hours: number;
    /** How many accepted pieces of evidence complete the activity. */
    required: number;
    community: boolean;
    /** What the student must hand in, in one sentence. */
    evidence: string;
}

export const COURSE_HOURS = 40;

export const COURSE_MODULES: Record<number, string> = {
    1: "Primeira checagem",
    2: "Pré-checagem: a Câmara da sua cidade",
    3: "Checagem",
    4: "Pós-checagem entre colegas",
    5: "Com a comunidade",
};

export const CURRICULUM: readonly Activity[] = [
    {
        id: "guided-check",
        module: 1,
        title: "Checagem guiada, do começo ao fim",
        kind: "guided-check",
        hours: 1,
        required: 1,
        community: false,
        evidence: "Uma checagem de treino enviada e corrigida.",
    },
    {
        id: "method-quiz",
        module: 1,
        title: "Princípios, etiquetas e fontes",
        kind: "quiz",
        hours: 2,
        required: 1,
        community: false,
        evidence: "Questionário com pelo menos 70% de acertos.",
    },
    {
        id: "select-sentences",
        module: 2,
        title: "Escolher frases checáveis de uma sessão",
        kind: "sentence-selection",
        hours: 2,
        required: 3,
        community: false,
        evidence: "Três frases escolhidas, cada uma com a justificativa.",
    },
    {
        id: "research-plan",
        module: 2,
        title: "Perguntas norteadoras e caminhos de busca",
        kind: "research-plan",
        hours: 2,
        required: 1,
        community: false,
        evidence: "Um plano com perguntas e onde procurar cada resposta.",
    },
    {
        id: "council-check-1",
        module: 3,
        title: "Primeira checagem da Câmara",
        kind: "council-check",
        hours: 4,
        required: 1,
        community: false,
        evidence: "Uma checagem enviada para a revisão de um colega.",
    },
    {
        id: "council-check-2",
        module: 3,
        title: "Segunda checagem da Câmara",
        kind: "council-check",
        hours: 5,
        required: 2,
        community: false,
        evidence: "Duas checagens enviadas para a revisão de colegas.",
    },
    {
        id: "council-check-3",
        module: 3,
        title: "Terceira checagem da Câmara",
        kind: "council-check",
        hours: 5,
        required: 3,
        community: false,
        evidence: "Três checagens enviadas para a revisão de colegas.",
    },
    {
        id: "cross-check",
        module: 4,
        title: "Refazer a checagem de dois colegas",
        kind: "cross-check",
        hours: 4,
        required: 2,
        community: false,
        evidence: "Duas revisões por pares, cada uma com conclusão própria.",
    },
    {
        id: "approved-check",
        module: 4,
        title: "Levar uma checagem até a aprovação",
        kind: "revision",
        hours: 2,
        required: 1,
        community: false,
        evidence: "Uma checagem aprovada pelo colega e pelo professor.",
    },
    {
        id: "community-listening",
        module: 5,
        title: "Ouvir moradores sobre a Câmara",
        kind: "community",
        hours: 4,
        required: 1,
        community: true,
        evidence:
            "Registro do encontro: local, data, público e o que foi perguntado.",
    },
    {
        id: "community-return",
        module: 5,
        title: "Devolver os resultados à comunidade",
        kind: "community",
        hours: 6,
        required: 1,
        community: true,
        evidence:
            "Registro da devolutiva, usando só checagens aprovadas pela turma.",
    },
    {
        id: "community-report",
        module: 5,
        title: "Relatório da ação de extensão",
        kind: "community",
        hours: 3,
        required: 1,
        community: true,
        evidence: "Relatório final com objetivos, público e avaliação.",
    },
];

export const getActivity = (id: string) =>
    CURRICULUM.find((activity) => activity.id === id);
