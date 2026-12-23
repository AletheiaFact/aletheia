import type { TransparencyDataInput } from "./transparency.schema";

/**
 * The organisation's facts published on /funding-transparency.
 *
 * Fill in only values taken from the statute, the board minutes or the
 * approved accounts. A value that is left out is shown as "to be published";
 * totals and shares of income are computed from the amounts, never typed.
 * The CNPJ, the address and the statute link stay in the footer locale
 * (public/locales/<lang>/footer.json), which this page reuses.
 * People (governance.board, governance.editorialTeam) are published only
 * with their consent.
 * The shape is checked by transparency.schema.ts (yarn test).
 *
 * Example of a year once its accounts are approved:
 *   { year: 2025, accountsUrl: "https://...", entries: [
 *       { source: "donations", amount: <total in BRL> } ] }
 */
export const transparencyData: TransparencyDataInput = {
    organization: {
        // public/locales/pt/about.json, "alertInfo"
        legalName: "Movimento Aletheia Fact",
    },
    governance: {},
    funding: {
        currency: "BRL",
        sources: [
            {
                id: "donations",
                kind: "donations",
                // docs/FUNDING.yml and home.json, "donateUrlButton"
                url: "https://donate.aletheiafact.org/",
            },
        ],
        years: [],
    },
};
