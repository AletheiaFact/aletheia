import { z } from "zod";
import type { Fetcher } from "./http";
import type { SenatorRecord } from "./senado";
import type { MemberRecord } from "./types";

const SPARQL = "https://query.wikidata.org/sparql";
/** P7480: Brazilian federal deputy ID, the Câmara's own number. */
const DEPUTY_IDS = `SELECT ?item ?id WHERE { ?item wdt:P7480 ?id }`;
/**
 * Brazilians (P27 Q155) born on one of the given days. Senators' offices are
 * modelled per state ("Paraná senator") and, like the politician occupation,
 * often missing, so neither is a usable filter.
 */
const braziliansBornOn = (dates: string[]) => `SELECT ?item ?birth ?name WHERE {
  VALUES ?birth { ${dates
      .map((date) => `"${date}T00:00:00Z"^^xsd:dateTime`)
      .join(" ")} }
  ?item wdt:P569 ?birth ; wdt:P27 wd:Q155 .
  { ?item rdfs:label ?name } UNION { ?item skos:altLabel ?name } UNION { ?item wdt:P1477 ?name }
  FILTER(LANG(?name) IN ("pt", "pt-br", "en", "mul"))
}`;

const Bindings = z.object({
    results: z.object({
        bindings: z.array(
            z.record(z.string(), z.object({ value: z.string() }))
        ),
    }),
});

async function query(get: Fetcher, sparql: string) {
    const body = await get(SPARQL, {
        accept: "application/sparql-results+json",
        params: { query: sparql },
    });
    return Bindings.parse(body).results.bindings;
}

/**
 * Senators whose birth date on Wikidata disagrees with the Senado's, checked
 * by hand (single Brazilian item with the name; two also carry the person's
 * former Câmara id). Remove an entry once Wikidata is corrected.
 */
const MANUAL_SENATORS: Record<string, { name: string; wikidataId: string }> = {
    "6295": { name: "Carlos Fávaro", wikidataId: "Q23892850" },
    "345": { name: "Flávio Arns", wikidataId: "Q10283051" },
    "5942": { name: "Marcos do Val", wikidataId: "Q43192998" },
    "4560": { name: "Sérgio Petecão", wikidataId: "Q10376208" },
};

const qid = (uri: string) => uri.slice(uri.lastIndexOf("/") + 1);

const nameTokens = (name: string) =>
    name
        .normalize("NFD")
        .replace(/\p{M}/gu, "")
        .toLowerCase()
        .split(/[^a-z]+/)
        .filter((token) => token.length > 2 && !/^(?:dos|das)$/.test(token));

/**
 * Ties members to Wikidata items. Deputies by the Câmara's id. Senators by
 * exact birth date plus a shared name, since no property holds the Senado's
 * id. Anything ambiguous stays unlinked for a person to settle: a wrong
 * link would put words in someone else's mouth.
 */
export async function linkMembers<T extends MemberRecord>(
    get: Fetcher,
    members: T[]
): Promise<MemberRecord[]> {
    const deputies = new Map<string, Set<string>>();
    for (const row of await query(get, DEPUTY_IDS)) {
        const ids = deputies.get(row.id.value) ?? new Set();
        deputies.set(row.id.value, ids.add(qid(row.item.value)));
    }
    const senators = new Map<string, { births: Set<string>; names: string[] }>();
    const birthDates = members.flatMap((member) => {
        const { birthDate } = member as T & SenatorRecord;
        return birthDate && /^\d{4}-\d{2}-\d{2}$/.test(birthDate)
            ? [birthDate]
            : [];
    });
    const people = birthDates.length
        ? await query(get, braziliansBornOn([...new Set(birthDates)]))
        : [];
    for (const row of people) {
        const id = qid(row.item.value);
        const entry = senators.get(id) ?? { births: new Set(), names: [] };
        entry.births.add(row.birth.value.slice(0, 10));
        entry.names.push(row.name.value);
        senators.set(id, entry);
    }

    return members.map((member) => {
        const { birthDate, ...record } = member as T & SenatorRecord;
        if (member.house === "camara") {
            const ids = [...(deputies.get(member.externalId) ?? [])];
            return ids.length === 1
                ? { ...record, wikidataId: ids[0], wikidataMatch: "house-id" }
                : record;
        }
        const manual = MANUAL_SENATORS[member.externalId];
        if (manual) {
            return {
                ...record,
                wikidataId: manual.wikidataId,
                wikidataMatch: "manual",
            };
        }
        const wanted = nameTokens(`${member.name} ${member.fullName ?? ""}`);
        const matches = [...senators].filter(
            ([, item]) =>
                !!birthDate &&
                item.births.has(birthDate) &&
                item.names.some((name) =>
                    nameTokens(name).some((token) => wanted.includes(token))
                )
        );
        return matches.length === 1
            ? {
                  ...record,
                  wikidataId: matches[0][0],
                  wikidataMatch: "name-and-birth",
              }
            : record;
    });
}
