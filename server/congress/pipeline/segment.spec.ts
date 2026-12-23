import { segmentSpeech, speakerTurns, splitSentences } from "./segment";

describe("splitSentences", () => {
    it.each([
        [
            "Sr. Presidente, o art. 5º da Constituição é claro. O Governo gastou R$ 1.200,50 por aluno.",
            [
                "Sr. Presidente, o art. 5º da Constituição é claro.",
                "O Governo gastou R$ 1.200,50 por aluno.",
            ],
        ],
        [
            "Agradeço a V. Exa. pela palavra. É isso?! Sim.",
            ["Agradeço a V. Exa. pela palavra.", "É isso?!", "Sim."],
        ],
        [
            "O desemprego caiu para 5,8% em 2025. 14 milhões saíram da pobreza.",
            [
                "O desemprego caiu para 5,8% em 2025.",
                "14 milhões saíram da pobreza.",
            ],
        ],
        [
            "O Ministro disse: “Vamos investir.” Depois recuou.",
            ["O Ministro disse: “Vamos investir.”", "Depois recuou."],
        ],
        ["O J. Silva votou contra", ["O J. Silva votou contra"]],
    ])("%s", (text, expected) => {
        expect(splitSentences(text)).toEqual(expected);
    });
});

describe("speakerTurns", () => {
    const transcript =
        "A SRA. MARIA SOUZA (Bloco/PXX - SP. Pela ordem. Sem revisão da oradora.) - Presidente, foram 300 obras.\n" +
        "O SR. PRESIDENTE (João Lima. PYY - RJ) - Conclua, Deputada.\n" +
        "A SRA. MARIA SOUZA (Bloco/PXX - SP) - Concluo.";

    it("keeps only the speaker's own words", () => {
        const text = speakerTurns(transcript, "Maria Souza");
        expect(text).toContain("300 obras");
        expect(text).toContain("Concluo");
        expect(text).not.toContain("Conclua, Deputada");
    });

    it("keeps a transcript without headers whole", () => {
        expect(speakerTurns("Foram 300 obras.", "Maria Souza")).toBe(
            "Foram 300 obras."
        );
    });
});

it("drops stenographic asides and keeps paragraphs", () => {
    expect(
        segmentSpeech(
            "O SR. ZÉ DA SILVA (PXX - BA) - Bom dia. (Pausa.)\nForam 10 leis. (Palmas.)",
            "Zé da Silva"
        )
    ).toEqual([["Bom dia."], ["Foram 10 leis."]]);
});

it("follows a member whose parliamentary name changed", () => {
    expect(
        segmentSpeech(
            "O SR. YURY DO PAREDÃO (Bloco/MDB - CE) - Foram 3 obras.\nO SR. PRESIDENTE (Hugo Motta. REPUBLICANOS - PB) - Obrigado.",
            "Yury Bruno"
        )
    ).toEqual([["Foram 3 obras."]]);
});
