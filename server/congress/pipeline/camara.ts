import { z } from "zod";
import { Fetcher, mapLimit } from "./http";
import type { MemberRecord, SpeechRecord } from "./types";

const API = "https://dadosabertos.camara.leg.br/api/v2";
const PAGE_SIZE = 100;
/** The API gives Brasília local time with no offset. */
const OFFSET = "-03:00";

const Deputies = z.object({
    dados: z.array(
        z.object({
            id: z.number(),
            nome: z.string(),
            siglaPartido: z.string().nullable(),
            siglaUf: z.string().nullable(),
        })
    ),
});

const Speeches = z.object({
    dados: z.array(
        z.object({
            dataHoraInicio: z.string(),
            tipoDiscurso: z.string().nullish(),
            urlTexto: z.string().nullish(),
            transcricao: z.string().nullish(),
            faseEvento: z.object({ titulo: z.string().nullish() }).nullish(),
        })
    ),
});

/** A published speech before segmentation; `transcript` is null while pending. */
export type RawSpeech = Omit<
    SpeechRecord,
    "paragraphs" | "sentences" | "pipelineVersion"
> & { transcript: string | null };

/** Everyone who held a seat at any time in the period, substitutes included. */
export async function fetchDeputies(
    get: Fetcher,
    from: string,
    to: string
): Promise<MemberRecord[]> {
    const load = async (params: Record<string, string | number>) =>
        Deputies.parse(
            await get(`${API}/deputados`, { params: { itens: 1000, ...params } })
        ).dados;
    const [period, current] = await Promise.all([
        load({ dataInicio: from, dataFim: to }),
        load({}),
    ]);
    const inOffice = new Set(current.map((deputy) => deputy.id));
    const members = new Map<number, MemberRecord>();
    for (const deputy of [...period, ...current]) {
        members.set(deputy.id, {
            house: "camara",
            externalId: String(deputy.id),
            name: deputy.nome,
            party: deputy.siglaPartido ?? "",
            state: deputy.siglaUf ?? "",
            inOffice: inOffice.has(deputy.id),
            profileUrl: `https://www.camara.leg.br/deputados/${deputy.id}`,
        });
    }
    return [...members.values()];
}

/** "(Bloco/PT - SP. Pela ordem.)" → PT, SP. The header has the party of the day. */
export function headerParty(transcript: string) {
    const match = transcript
        .slice(0, 400)
        .match(/\((?:Bloco\/)?([\p{L} ]{2,25}?)\s*[-–]\s*([A-Z]{2})\b/u);
    return match ? { party: match[1].trim(), state: match[2] } : null;
}

export async function fetchDeputySpeeches(
    get: Fetcher,
    member: MemberRecord,
    from: string,
    to: string
): Promise<RawSpeech[]> {
    const rows: z.output<typeof Speeches>["dados"] = [];
    for (let page = 1; ; page++) {
        const { dados } = Speeches.parse(
            await get(`${API}/deputados/${member.externalId}/discursos`, {
                params: {
                    dataInicio: from,
                    dataFim: to,
                    ordenarPor: "dataHoraInicio",
                    ordem: "ASC",
                    itens: PAGE_SIZE,
                    pagina: page,
                },
            })
        );
        rows.push(...dados);
        if (dados.length < PAGE_SIZE) break;
    }
    // Two speeches can share a start minute; a counter keeps ids unique and
    // stable, since the order is by time and the API never renumbers.
    const seen = new Map<string, number>();
    return rows.map((row) => {
        const time = row.dataHoraInicio.slice(0, 16);
        const nth = (seen.get(time) ?? 0) + 1;
        seen.set(time, nth);
        const transcript = row.transcricao?.trim() || null;
        return {
            house: "camara",
            externalId: `${member.externalId}-${time}${nth > 1 ? `-${nth}` : ""}`,
            memberExternalId: member.externalId,
            memberName: member.name,
            party: member.party,
            state: member.state,
            ...(transcript ? headerParty(transcript) : null),
            startedAt: `${time}:00${OFFSET}`,
            sessionType: [row.faseEvento?.titulo, row.tipoDiscurso]
                .filter(Boolean)
                .join(" - "),
            sourceUrl:
                row.urlTexto ||
                `https://www.camara.leg.br/deputados/${member.externalId}`,
            transcript,
        };
    });
}

export async function fetchCamara(get: Fetcher, from: string, to: string) {
    const members = await fetchDeputies(get, from, to);
    const speeches = await mapLimit(members, 8, (member) =>
        fetchDeputySpeeches(get, member, from, to)
    );
    return { members, speeches: speeches.flat() };
}
