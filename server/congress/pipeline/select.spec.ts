import { partyBalance, selectEvenly } from "./select";

const pool = (party: string, count: number, score: number) =>
    Array.from({ length: count }, (_, i) => ({
        id: `${party}-${i}`,
        party,
        memberId: `${party}-m${i % 3}`,
        score: score - i / 1000,
    }));
const none = { selectedByParty: {}, selectedByMember: {} };

describe("selectEvenly", () => {
    it("follows speech share even when one party's sentences score higher", () => {
        const picked = selectEvenly(
            [...pool("A", 50, 0.99), ...pool("B", 50, 0.6)],
            10,
            { speechesByParty: { A: 50, B: 50 }, ...none }
        );
        expect(picked.filter((c) => c.party === "A")).toHaveLength(5);
    });

    it("makes up for earlier days", () => {
        const picked = selectEvenly(
            [...pool("A", 50, 0.9), ...pool("B", 50, 0.9)],
            4,
            {
                speechesByParty: { A: 50, B: 50 },
                selectedByParty: { A: 4 },
                selectedByMember: {},
            }
        );
        expect(picked.map((c) => c.party)).toEqual(["B", "B", "B", "B"]);
    });

    it("spreads a party's slots over its members", () => {
        const picked = selectEvenly(pool("A", 9, 0.9), 3, {
            speechesByParty: { A: 1 },
            ...none,
        });
        expect(new Set(picked.map((c) => c.memberId)).size).toBe(3);
    });

    it("does not depend on input order and stops at the pool size", () => {
        const all = [...pool("A", 4, 0.9), ...pool("B", 4, 0.8)];
        const history = { speechesByParty: { A: 3, B: 1 }, ...none };
        expect(selectEvenly([...all].reverse(), 6, history)).toEqual(
            selectEvenly(all, 6, history)
        );
        expect(selectEvenly(all, 99, history)).toHaveLength(8);
    });
});

it("reports each party's gap between speech share and selected share", () => {
    const [a, b] = partyBalance({
        A: { speeches: 75, checkable: 10, selected: 6 },
        B: { speeches: 25, checkable: 10, selected: 4 },
    });
    expect(a.gap).toBeCloseTo(-0.15);
    expect(b.gap).toBeCloseTo(0.15);
});
