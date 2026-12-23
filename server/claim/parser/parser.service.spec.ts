import { ParserService } from "./parser.service";
import { SentenceHashService } from "../admin-editor/sentence-hash.service";

const md5 = require("md5");

// Stores nothing: each create answers with what it was given.
const build = () => {
    const echo = () => ({ create: vi.fn(async (body: any) => body) });
    const speech = echo();
    const paragraph = echo();
    const sentence = echo();
    const unattributed = echo();
    const parser = new ParserService(
        speech as any,
        paragraph as any,
        sentence as any,
        unattributed as any,
        new SentenceHashService()
    );
    return { parser, sentence, unattributed };
};

const REVISION = "r1";
const contents = async (speech: any) =>
    Promise.all(
        speech.content.map(async (paragraph: any) =>
            (await Promise.all(paragraph.content)).map(
                (sentence: any) => sentence.content
            )
        )
    );

describe("ParserService.parse", () => {
    describe("segmented content", () => {
        const segments = [
            [
                "Sr. Presidente, o art. 5 da Constituição é claro.",
                "Gastamos 10%; sobraram 90%.",
            ],
            ["Obrigado."],
        ];

        it("stores the sentences exactly as given", async () => {
            const { parser } = build();
            const speech: any = await parser.parse(segments, REVISION);
            expect(await contents(speech)).toEqual(segments);
        });

        it("numbers and hashes with the same formulas as text", async () => {
            const { parser } = build();
            const speech: any = await parser.parse(segments, REVISION);
            const text = segments.map((p) => p.join(" ")).join("\n\n");
            const first = md5(`1${text}${segments[0].join(" ")}`);
            const second = md5(`2${text}${segments[1].join(" ")}`);
            expect(speech.content.map((p: any) => p.data_hash)).toEqual([
                first,
                second,
            ]);
            const sentences = await Promise.all(
                speech.content.flatMap((p: any) => p.content)
            );
            expect(sentences.map((s: any) => s.data_hash)).toEqual([
                md5(`${first}1${segments[0][0]}`),
                md5(`${first}2${segments[0][1]}`),
                md5(`${second}3${segments[1][0]}`),
            ]);
            expect(sentences.map((s: any) => s.props.id)).toEqual([1, 2, 3]);
        });

        it("gives a repeated sentence two hashes", async () => {
            const { parser, sentence } = build();
            await parser.parse([["Muito bem.", "Muito bem."]], REVISION);
            const [a, b] = sentence.create.mock.calls.map(
                ([body]: any) => body.data_hash
            );
            expect(a).not.toBe(b);
        });

        it("can store unattributed content", async () => {
            const { parser, unattributed } = build();
            await parser.parse(segments, REVISION, null, "Unattributed" as any);
            expect(unattributed.create).toHaveBeenCalledTimes(1);
        });
    });

    it("keeps splitting text, and keeps its hashes", async () => {
        const { parser } = build();
        const speech: any = await parser.parse(
            "Primeira frase; segunda parte. Outra frase.\n\nFim.",
            REVISION
        );
        expect(await contents(speech)).toEqual([
            ["Primeira frase;", "segunda parte.", "Outra frase."],
            ["Fim."],
        ]);
        // Taken from the parser before it accepted segmented content.
        const sentences = await Promise.all(
            speech.content.flatMap((p: any) => p.content)
        );
        expect({
            paragraphs: speech.content.map((p: any) => p.data_hash),
            sentences: sentences.map((s: any) => s.data_hash),
        }).toEqual({
            paragraphs: [
                "0d1601c71269ecbddb1bd118be18bfda",
                "38bd21de19d602313f7657b181c40cbd",
            ],
            sentences: [
                "57687a9bfedc8486c8baab6b397003d7",
                "a2c8dc5e38e7e9aada05665cc2ebac6e",
                "d8a7231000dfc88ddf1245dc0bbbce01",
                "96b60858e2fa35a7338763cb624cfdc0",
            ],
        });
    });
});
