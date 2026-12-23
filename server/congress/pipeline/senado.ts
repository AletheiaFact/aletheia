import { z } from "zod";
import type { RawSpeech } from "./camara";
import { Fetcher, mapLimit, NotFoundUpstream } from "./http";
import type { MemberRecord } from "./types";

const API = "https://legis.senado.leg.br/dadosabertos";

/** The API turns a one-item list into a bare object. */
const listOf = <T extends z.ZodType>(item: T) =>
    z.preprocess(
        (value) =>
            value === undefined || value === null
                ? []
                : Array.isArray(value)
                ? value
                : [value],
        z.array(item)
    );

const Identification = z.object({
    CodigoParlamentar: z.string(),
    NomeParlamentar: z.string(),
    NomeCompletoParlamentar: z.string().optional(),
    SiglaPartidoParlamentar: z.string().optional(),
    UfParlamentar: z.string().optional(),
    UrlPaginaParlamentar: z.string().optional(),
});

const CurrentSenators = z.object({
    ListaParlamentarEmExercicio: z.object({
        Parlamentares: z.object({
            Parlamentar: listOf(
                z.object({
                    IdentificacaoParlamentar: Identification,
                    Mandato: z
                        .object({ UfParlamentar: z.string().optional() })
                        .optional(),
                })
            ),
        }),
    }),
});

const SenatorDetail = z.object({
    DetalheParlamentar: z.object({
        Parlamentar: z.object({
            IdentificacaoParlamentar: Identification,
            DadosBasicosParlamentar: z
                .object({ DataNascimento: z.string().optional() })
                .optional(),
        }),
    }),
});

const Pronouncement = z.object({
    CodigoPronunciamento: z.string(),
    Data: z.string(),
    TipoUsoPalavra: z.object({ Descricao: z.string().optional() }).optional(),
    TextoIntegral: z.string().optional(),
    TextoIntegralTxt: z.string().optional(),
    TipoAutor: z.string().optional(),
    FuncaoAutor: z.string().optional(),
    NomeAutor: z.string().optional(),
    CodigoParlamentar: z.string().optional(),
    Partido: z.string().optional(),
    UF: z.string().optional(),
});

const Sessions = z.object({
    DiscursosSessao: z.object({
        Sessoes: z
            .object({
                Sessao: listOf(
                    z.object({
                        SiglaCasa: z.string().optional(),
                        DescricaoSessao: z.string().optional(),
                        HoraInicio: z.string().optional(),
                        Pronunciamentos: z
                            .object({ Pronunciamento: listOf(Pronouncement) })
                            .nullish(),
                    })
                ),
            })
            .nullish(),
    }),
});

/** Wikidata has no property for the Senado id, so birth date is needed to link. */
export type SenatorRecord = MemberRecord & { birthDate?: string };

async function fetchSenator(get: Fetcher, code: string) {
    return SenatorDetail.parse(
        await get(`${API}/senador/${code}.json`)
    ).DetalheParlamentar.Parlamentar;
}

/** A text the Senado has listed but not published yet comes back empty or 404. */
async function fetchText(get: Fetcher, code: string): Promise<string | null> {
    try {
        const body = await get(`${API}/discurso/texto-integral/${code}`, {
            accept: "text/plain, */*",
        });
        return String(body).trim() || null;
    } catch (error) {
        if (error instanceof NotFoundUpstream) return null;
        throw error;
    }
}

export async function fetchSenado(get: Fetcher, from: string, to: string) {
    const compact = (date: string) => date.replace(/-/g, "");
    const [current, sessions] = await Promise.all([
        get(`${API}/senador/lista/atual.json`).then((body) =>
            CurrentSenators.parse(body)
        ),
        get(
            `${API}/plenario/lista/discursos/${compact(from)}/${compact(to)}.json`
        ).then((body) => Sessions.parse(body)),
    ]);

    const rows = (sessions.DiscursosSessao.Sessoes?.Sessao ?? []).flatMap(
        (session) =>
            (session.Pronunciamentos?.Pronunciamento ?? []).map((row) => ({
                ...row,
                session,
            }))
    );
    // Guests, ministers and deputies in joint sessions are not senators.
    const isSenator = (row: typeof rows[number]) =>
        !!row.CodigoParlamentar && /SENADOR/i.test(row.FuncaoAutor ?? row.TipoAutor ?? "");
    const own = rows.filter(isSenator);

    const currentList =
        current.ListaParlamentarEmExercicio.Parlamentares.Parlamentar;
    const inOffice = new Set(
        currentList.map((item) => item.IdentificacaoParlamentar.CodigoParlamentar)
    );
    const codes = [
        ...new Set([...inOffice, ...own.map((row) => row.CodigoParlamentar!)]),
    ];
    const members = await mapLimit(codes, 6, async (code): Promise<SenatorRecord> => {
        const detail = await fetchSenator(get, code);
        const id = detail.IdentificacaoParlamentar;
        const spoke = own.find((row) => row.CodigoParlamentar === code);
        return {
            house: "senado",
            externalId: code,
            name: id.NomeParlamentar,
            fullName: id.NomeCompletoParlamentar,
            party: id.SiglaPartidoParlamentar ?? spoke?.Partido ?? "",
            state: id.UfParlamentar ?? spoke?.UF ?? "",
            inOffice: inOffice.has(code),
            profileUrl: `https://www25.senado.leg.br/web/senadores/senador/-/perfil/${code}`,
            birthDate: detail.DadosBasicosParlamentar?.DataNascimento,
        };
    });
    const byCode = new Map(members.map((member) => [member.externalId, member]));

    const speeches = await mapLimit(own, 8, async (row): Promise<RawSpeech> => {
        const member = byCode.get(row.CodigoParlamentar!)!;
        // The list has no time per speech, only the session's start.
        const time = (row.session.HoraInicio ?? "12:00:00").slice(0, 8);
        return {
            house: "senado",
            externalId: row.CodigoPronunciamento,
            memberExternalId: member.externalId,
            memberName: member.name,
            party: row.Partido ?? member.party,
            state: row.UF ?? member.state,
            startedAt: `${row.Data}T${time}-03:00`,
            sessionType: [row.session.DescricaoSessao, row.TipoUsoPalavra?.Descricao]
                .filter(Boolean)
                .join(" - "),
            sourceUrl:
                row.TextoIntegral ??
                `https://www25.senado.leg.br/web/atividade/pronunciamentos/-/p/texto/${row.CodigoPronunciamento}`,
            transcript: await fetchText(get, row.CodigoPronunciamento),
        };
    });
    return { members, speeches, notSenators: rows.length - own.length };
}
