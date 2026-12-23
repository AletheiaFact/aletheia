/**
 * Fetches a period of both houses into one JSON file, for replays.
 * node dist/server/congress/worker/fetch.js 2026-05-01 2026-05-31 out.json
 */
import { writeFileSync } from "fs";
import { fetchCamara } from "../pipeline/camara";
import { createFetcher } from "../pipeline/http";
import { fetchSenado } from "../pipeline/senado";
import { linkMembers } from "../pipeline/wikidata";

async function main([from, to, out]: string[]) {
    if (!from || !to || !out) {
        throw new Error("usage: fetch <from> <to> <out.json>");
    }
    const get = createFetcher();
    const [camara, senado] = await Promise.all([
        fetchCamara(get, from, to),
        fetchSenado(get, from, to),
    ]);
    const members = await linkMembers(get, [
        ...camara.members,
        ...senado.members,
    ]);
    const speeches = [...camara.speeches, ...senado.speeches];
    writeFileSync(out, JSON.stringify({ from, to, members, speeches }));
    const pending = speeches.filter((speech) => !speech.transcript).length;
    const unlinked = members.filter((member) => !member.wikidataId);
    process.stdout.write(
        `${camara.speeches.length} camara + ${senado.speeches.length} senado speeches, ` +
            `${pending} without text yet, ${senado.notSenators} by non-senators skipped; ` +
            `${members.length} members, unlinked: ${unlinked.map((m) => m.name).join(", ") || "none"}\n`
    );
}

main(process.argv.slice(2)).catch((error) => {
    process.stderr.write(`${error.stack ?? error}\n`);
    process.exit(1);
});
