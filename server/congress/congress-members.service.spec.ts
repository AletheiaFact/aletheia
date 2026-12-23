import { CongressMembersService } from "./congress-members.service";
import type { MemberRecord } from "./pipeline/types";

const member = (extra: Partial<MemberRecord> = {}): MemberRecord => ({
    house: "camara",
    externalId: "1",
    name: "Fulana",
    party: "ABC",
    state: "SP",
    inOffice: true,
    wikidataId: "Q1",
    wikidataMatch: "house-id",
    ...extra,
});

const build = (options: {
    stored?: any;
    holder?: { _id: string; isDeleted: boolean };
    unidentified?: string;
    created?: any;
}) => {
    const congress = {
        findMember: vi.fn(async () => options.stored ?? null),
        saveMember: vi.fn(async () => ({})),
        findPersonalityByWikidata: vi.fn(async () => options.holder ?? null),
        findUnidentifiedPersonality: vi.fn(
            async () => options.unidentified ?? null
        ),
    };
    const personalities = {
        findOrCreatePersonality: vi.fn(async () => {
            if (options.created instanceof Error) throw options.created;
            return options.created;
        }),
    };
    const service = new CongressMembersService(
        congress as any,
        personalities as any
    );
    return {
        congress,
        personalities,
        upsert: async (record: MemberRecord) =>
            (await service.upsertAll([record]))[0],
    };
};

const savedWith = (congress: any) => congress.saveMember.mock.calls[0];

describe("CongressMembersService", () => {
    it("links to the personality that holds the Wikidata id", async () => {
        const { upsert, congress, personalities } = build({
            holder: { _id: "p1", isDeleted: false },
        });
        expect(await upsert(member())).toEqual({
            house: "camara",
            externalId: "1",
            status: "linked",
            personality: "p1",
        });
        expect(savedWith(congress)[1]).toBe("p1");
        expect(personalities.findOrCreatePersonality).not.toHaveBeenCalled();
    });

    it("creates the personality when nobody holds the id", async () => {
        const { upsert, personalities } = build({
            created: { _id: "p2", wikidata: "Q1" },
        });
        expect(await upsert(member())).toMatchObject({
            status: "linked",
            personality: "p2",
        });
        expect(personalities.findOrCreatePersonality).toHaveBeenCalledWith({
            name: "Fulana",
            wikidata: { id: "Q1" },
        });
    });

    it.each([
        [
            "a namesake with another id",
            { created: { _id: "p9", wikidata: "Q9" } },
            "namesake-with-other-wikidata",
        ],
        [
            "a namesake without an id",
            { unidentified: "p9" },
            "namesake-without-wikidata",
        ],
        [
            "a deleted personality",
            { holder: { _id: "p9", isDeleted: true } },
            "personality-deleted",
        ],
        ["an item that is refused", { created: null }, "wikidata-unusable"],
    ])("never links to %s", async (_case, options, reason) => {
        const { upsert, congress } = build(options as any);
        const result = await upsert(member());
        expect(result).toMatchObject({ status: "conflict", reason });
        expect(result.personality).toBeUndefined();
        expect(savedWith(congress)[1]).toBeUndefined();
    });

    it("does not touch a namesake without an id", async () => {
        const { upsert, personalities } = build({ unidentified: "p9" });
        await upsert(member());
        expect(personalities.findOrCreatePersonality).not.toHaveBeenCalled();
    });

    it("stores a member without a Wikidata id, or with an unsure match, unlinked", async () => {
        const holder = { _id: "p1", isDeleted: false };
        const { upsert, congress } = build({ holder });
        expect(await upsert(member({ wikidataId: undefined }))).toMatchObject({
            status: "unlinked",
            reason: "no-wikidata",
        });
        expect(
            await upsert(member({ wikidataMatch: "name-and-birth" }))
        ).toMatchObject({
            status: "unlinked",
            reason: "match-needs-confirmation",
        });
        expect(
            await upsert(member({ wikidataMatch: undefined }))
        ).toMatchObject({ status: "unlinked" });
        expect(congress.saveMember).toHaveBeenCalledTimes(3);
    });

    it("stores the member and goes on when Wikidata is down", async () => {
        const { upsert, congress } = build({ created: new Error("503") });
        expect(await upsert(member())).toMatchObject({
            status: "failed",
            reason: "personality-service-error",
        });
        expect(congress.saveMember).toHaveBeenCalled();
    });

    describe("a member already linked", () => {
        const stored = {
            wikidataId: "Q1",
            wikidataMatch: "house-id",
            personality: "p1",
        };

        it("keeps the link when the id changes without a person", async () => {
            const { upsert, congress } = build({
                stored,
                holder: { _id: "p2", isDeleted: false },
            });
            expect(await upsert(member({ wikidataId: "Q2" }))).toMatchObject({
                status: "conflict",
                personality: "p1",
                reason: "already-linked-to-other-wikidata",
            });
            expect(savedWith(congress)[0].wikidataId).toBe("Q1");
        });

        it("moves the link when a person chose the id", async () => {
            const { upsert } = build({
                stored,
                holder: { _id: "p2", isDeleted: false },
            });
            expect(
                await upsert(
                    member({ wikidataId: "Q2", wikidataMatch: "manual" })
                )
            ).toMatchObject({ status: "linked", personality: "p2" });
        });

        it("keeps a person's choice on the next daily run", async () => {
            const { upsert, congress } = build({
                stored: { ...stored, wikidataMatch: "manual" },
                holder: { _id: "p1", isDeleted: false },
            });
            await upsert(member({ wikidataId: "Q7" }));
            expect(congress.findPersonalityByWikidata).toHaveBeenCalledWith(
                "Q1"
            );
            expect(savedWith(congress)[0].wikidataMatch).toBe("manual");
        });

        it("survives a run that found no id", async () => {
            const { upsert } = build({
                stored,
                holder: { _id: "p1", isDeleted: false },
            });
            expect(
                await upsert(
                    member({ wikidataId: undefined, wikidataMatch: undefined })
                )
            ).toMatchObject({ status: "linked", personality: "p1" });
        });
    });
});
