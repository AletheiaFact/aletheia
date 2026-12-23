import { partyBalance, rangeBound, speechTitle } from "./congress.rules";

describe("speechTitle", () => {
    it("names the speaker, the house and the time in Brasília", () => {
        expect(
            speechTitle({
                house: "camara",
                memberName: "Fulana de Tal",
                startedAt: new Date("2026-11-12T17:32:00Z"),
            })
        ).toBe("Discurso de Fulana de Tal na Câmara em 12/11/2026, 14h32");
        expect(
            speechTitle({
                house: "senado",
                memberName: "Beltrano",
                startedAt: new Date("2026-11-13T03:05:00Z"),
            })
        ).toBe("Discurso de Beltrano no Senado em 13/11/2026, 00h05");
    });
});

describe("partyBalance", () => {
    it("compares each party's share of drafts with its share of speeches", () => {
        const rows = partyBalance([
            { party: "B", speeches: 25, checkable: 10, selected: 1 },
            { party: "A", speeches: 75, checkable: 30, selected: 1 },
        ]);
        expect(rows.map((row) => row.party)).toEqual(["A", "B"]);
        expect(rows[0]).toMatchObject({
            speechShare: 0.75,
            selectedShare: 0.5,
            gap: -0.25,
        });
        expect(rows[1].gap).toBe(0.25);
    });

    it("reports no gap before anything is selected", () => {
        expect(
            partyBalance([
                { party: "A", speeches: 3, checkable: 0, selected: 0 },
            ])
        ).toEqual([
            {
                party: "A",
                speeches: 3,
                speechShare: 1,
                checkable: 0,
                selected: 0,
                selectedShare: 0,
                gap: 0,
            },
        ]);
    });
});

describe("rangeBound", () => {
    it("covers whole days in Brasília and keeps exact times", () => {
        expect(rangeBound("2026-11-12", "from").toISOString()).toBe(
            "2026-11-12T03:00:00.000Z"
        );
        expect(rangeBound("2026-11-12", "to").toISOString()).toBe(
            "2026-11-13T02:59:59.999Z"
        );
        expect(rangeBound("2026-11-12T10:00:00Z", "to").toISOString()).toBe(
            "2026-11-12T10:00:00.000Z"
        );
    });
});
