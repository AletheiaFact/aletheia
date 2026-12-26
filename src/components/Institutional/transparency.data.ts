import type { TransparencyDataInput } from "./transparency.schema";

/**
 * The organisation's facts published on /funding-transparency.
 *
 * Fill in only values taken from the statute, the board minutes or the
 * approved accounts. A value that is left out is shown as "to be published";
 * totals and shares of income are computed from the amounts, never typed.
 * The CNPJ stays in the footer locale
 * (public/locales/<lang>/footer.json), which this page reuses.
 * People (governance.board, governance.editorialTeam) are published only
 * with their consent.
 * The shape is checked by transparency.schema.ts (yarn test).
 *
 * A source with no entry in `funding.years`, and a year with no amount and
 * no accounts yet, are listed in one table with their amounts to be
 * published. A year gets its own table from its first amount.
 *
 * Example of a year once its accounts are approved:
 *   { year: 2025, accountsUrl: "https://...", entries: [
 *       { source: "donations", amount: <total in BRL> } ] }
 */
export const transparencyData: TransparencyDataInput = {
    organization: {
        // public/locales/pt/about.json, "alertInfo"
        legalName: "Movimento Aletheia Fact",
        // CNPJ registration, legal nature 399-9
        legalForm: {
            pt: "Associação privada sem fins lucrativos (pessoa jurídica de direito privado; natureza jurídica 399-9, Associação Privada, no cadastro do CNPJ)",
            en: 'Private non-profit association (a legal entity under private law; legal-nature code 399-9, "Associação Privada", on the federal tax registration)',
        },
        // Statute, Art. 1
        foundedOn: "2022-01-20",
    },
    governance: {
        // Statute, Arts. 9, 10 (I and VII), 12 (I) and 19
        structure: {
            pt: "o estatuto prevê dois órgãos: a Assembleia Geral, órgão deliberativo e consultivo formado pelos membros, e a Diretoria Executiva, órgão executivo com quatro cargos (Presidente, Vice-presidente, Secretário e Tesoureiro), eleita pela Assembleia Geral para mandatos de um ano (estatuto, Arts. 9, 10, VII, 12, I, e 19); o estatuto proíbe qualquer remuneração aos seus integrantes (Art. 10, I)",
            en: "the statute provides for two bodies: the General Assembly, the deliberative and consultative body formed by the members, and the Executive Board, the executive body of four officers (President, Vice-President, Secretary and Treasurer), elected by the General Assembly for one-year terms (statute, Arts. 9, 10 VII, 12 I and 19); the statute forbids any pay to its members (Art. 10, I)",
        },
    },
    funding: {
        currency: "BRL",
        sources: [
            {
                id: "donations",
                kind: "donations",
                // docs/FUNDING.yml and home.json, "donateUrlButton"
                url: "https://donate.aletheiafact.org/",
            },
            {
                // The 2026 campaign on Catarse. No kind of its own: the
                // name is what the page shows.
                id: "crowdfunding-meu-candidato",
                kind: "other",
                name: {
                    pt: "Financiamento coletivo (campanha “Meu Candidato”, Catarse)",
                    en: 'Crowdfunding ("Meu Candidato" campaign, Catarse)',
                },
            },
        ],
        years: [
            // Amount to be published (funding.crowdfundingPending)
            { year: 2026, entries: [{ source: "crowdfunding-meu-candidato" }] },
        ],
    },
};
