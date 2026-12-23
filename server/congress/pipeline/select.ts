import type { PartyBalanceRow } from "./types";

/**
 * Even-handed selection. People can approve only a few drafts a day, so a
 * cap applies, and what fills it must not depend on who is checking or on
 * how provocative a party's speeches read.
 *
 * Rule: each party's target is its share of speeches in the period. The
 * next slot always goes to the party furthest below its target; inside the
 * party, to the member with the fewest selected so far; inside the member,
 * to the highest score. The score never sees party, state, house or name.
 * Everything is deterministic, so anyone can re-run a day and get the same
 * list.
 */
export interface Candidate {
    id: string;
    party: string;
    memberId: string;
    score: number;
}

export interface SelectionHistory {
    /** Speeches per party in the balance period, today's included. */
    speechesByParty: Record<string, number>;
    selectedByParty: Record<string, number>;
    selectedByMember: Record<string, number>;
}

export function selectEvenly<T extends Candidate>(
    candidates: T[],
    cap: number,
    history: SelectionHistory
): T[] {
    const speeches = history.speechesByParty;
    const totalSpeeches = Object.values(speeches).reduce((a, b) => a + b, 0);
    const byParty = { ...history.selectedByParty };
    const byMember = { ...history.selectedByMember };
    let total = Object.values(byParty).reduce((a, b) => a + b, 0);

    const pools = new Map<string, T[]>();
    for (const candidate of candidates) {
        const pool = pools.get(candidate.party) ?? [];
        pool.push(candidate);
        pools.set(candidate.party, pool);
    }

    const selected: T[] = [];
    while (selected.length < cap && pools.size) {
        const [party] = [...pools.keys()]
            .map((name) => {
                const share = totalSpeeches
                    ? (speeches[name] ?? 0) / totalSpeeches
                    : 0;
                return [name, share * (total + 1) - (byParty[name] ?? 0)] as const;
            })
            .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
        const pool = pools.get(party)!;
        pool.sort(
            (a, b) =>
                (byMember[a.memberId] ?? 0) - (byMember[b.memberId] ?? 0) ||
                b.score - a.score ||
                a.id.localeCompare(b.id)
        );
        const pick = pool.shift()!;
        if (!pool.length) pools.delete(party);
        selected.push(pick);
        byParty[party] = (byParty[party] ?? 0) + 1;
        byMember[pick.memberId] = (byMember[pick.memberId] ?? 0) + 1;
        total++;
    }
    return selected;
}

export function partyBalance(
    counts: Record<
        string,
        { speeches: number; checkable: number; selected: number }
    >
): PartyBalanceRow[] {
    const rows = Object.entries(counts);
    const speeches = rows.reduce((sum, [, c]) => sum + c.speeches, 0);
    const selected = rows.reduce((sum, [, c]) => sum + c.selected, 0);
    return rows
        .map(([party, c]) => {
            const speechShare = speeches ? c.speeches / speeches : 0;
            const selectedShare = selected ? c.selected / selected : 0;
            return {
                party,
                ...c,
                speechShare,
                selectedShare,
                gap: selectedShare - speechShare,
            };
        })
        .sort((a, b) => b.speeches - a.speeches || a.party.localeCompare(b.party));
}
