import { personalityWikidataFields } from "./wikidata.rules";

const logger = { warn: vi.fn(), error: vi.fn() } as any;
const read = (personality: any, fetch: (id: string) => Promise<any>) =>
    personalityWikidataFields(personality, fetch, logger);

describe("personalityWikidataFields", () => {
    const stored = { _id: "p1", wikidata: "Q1" };
    const suggestion = { wikidata: "Q1" };

    it("returns only the fields with a value", async () => {
        const fetch = async () => ({
            image: "i",
            description: undefined,
            name: null,
        });
        expect(await read(stored, fetch)).toEqual({ image: "i" });
        expect(Object.keys((await read(suggestion, fetch))!)).toEqual([
            "image",
        ]);
    });

    it("does not ask Wikidata without an id", async () => {
        const fetch = vi.fn();
        expect(await read({ _id: "p1", wikidata: null }, fetch)).toEqual({});
        expect(fetch).not.toHaveBeenCalled();
    });

    it.each([
        [
            "an item of another type",
            async () => ({ isAllowedProp: false, name: "x" }),
        ],
        [
            "a failed request",
            async () => {
                throw new Error("down");
            },
        ],
    ])(
        "%s adds nothing to a stored personality and drops a suggestion",
        async (_name, fetch) => {
            expect(await read(stored, fetch)).toEqual({});
            expect(await read(suggestion, fetch)).toBeNull();
        }
    );
});
