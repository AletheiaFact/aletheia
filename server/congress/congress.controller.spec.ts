import { Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AbilityFactory } from "../auth/ability/ability.factory";
import { FeatureFlagService } from "../feature-flag/feature-flag.service";
import { CongressFilingService } from "./congress-filing.service";
import { CongressMembersService } from "./congress-members.service";
import { CongressController } from "./congress.controller";

const ID = "62585756d665dc7bf4b14aa3";

const member = {
    house: "camara",
    externalId: "204554",
    name: "Fulana",
    party: "ABC",
    state: "SP",
    inOffice: true,
};
const speech = {
    house: "senado",
    externalId: "s-1",
    memberExternalId: "5012",
    memberName: "Beltrano",
    party: "ABC",
    state: "SP",
    startedAt: "2026-11-12T14:32:00-03:00",
    sourceUrl: "https://www25.senado.leg.br/discurso/1",
    paragraphs: [["Bom dia.", "O PIB cresceu 3%."]],
    sentences: [
        { index: 0, text: "Bom dia.", score: 0.1, checkable: false },
        { index: 1, text: "O PIB cresceu 3%.", score: 0.9, checkable: true },
    ],
    pipelineVersion: "v1",
};
const draft = {
    house: "senado",
    speechExternalId: "s-1",
    sentenceIndex: 1,
    questions: [],
    sources: [],
    draftedBy: "drafter",
};

const WRITES = [
    ["put", "members", { members: [member] }],
    ["post", "speeches", { speeches: [speech] }],
    ["post", "drafts", draft],
] as const;

const USERS: Record<string, unknown> = {
    m2m: { isM2M: true, role: { main: "integration" } },
    admin: { _id: ID, role: { main: "admin" } },
    reviewer: { _id: ID, role: { main: "reviewer" } },
    "fact-checker": { _id: ID, role: { main: "fact-checker" } },
    regular: { _id: ID, role: { main: "regular" } },
};

describe("CongressController", () => {
    let app: any;
    const flags = { isEnableCongressPages: vi.fn(() => true) };
    const congress = { upsertSpeech: vi.fn(async () => "created") };
    const reads = {
        listMembers: vi.fn(async (_query: any) => ({ data: [] })),
        getByPersonality: vi.fn(async () => ({ member: null })),
        getStats: vi.fn(async (_range: any) => ({ rows: [] })),
    };
    const members = { upsertAll: vi.fn(async () => []) };
    const filing = { file: vi.fn(async () => ({ created: true })) };

    beforeAll(async () => {
        const testingModule = await Test.createTestingModule({
            controllers: [CongressController],
            providers: [
                Reflector,
                AbilityFactory,
                { provide: "CongressService", useValue: congress },
                { provide: "CongressReadService", useValue: reads },
                { provide: CongressMembersService, useValue: members },
                { provide: CongressFilingService, useValue: filing },
                { provide: FeatureFlagService, useValue: flags },
            ],
        }).compile();
        app = testingModule.createNestApplication();
        app.use((req: any, _res: any, next: () => void) => {
            req.user = USERS[req.headers["x-user"]];
            next();
        });
        await app.init();
    });
    afterAll(() => app.close());
    beforeEach(() => {
        vi.clearAllMocks();
        flags.isEnableCongressPages.mockReturnValue(true);
    });

    const send = (method: "put" | "post", path: string, user?: string) => {
        const req = request(app.getHttpServer())[method](
            `/api/congress/${path}`
        );
        return user ? req.set("x-user", user) : req;
    };
    const get = (path: string) =>
        request(app.getHttpServer()).get(`/api/congress/${path}`);
    const untouched = () => {
        expect(members.upsertAll).not.toHaveBeenCalled();
        expect(congress.upsertSpeech).not.toHaveBeenCalled();
        expect(filing.file).not.toHaveBeenCalled();
    };

    describe.each(WRITES)("%s %s", (method, path, body) => {
        it.each(["m2m", "admin"])(
            "accepts %s, with the flag off",
            async (user) => {
                flags.isEnableCongressPages.mockReturnValue(false);
                const res = await send(method, path, user).send(body);
                expect(res.status).toBe(method === "put" ? 200 : 201);
            }
        );

        it.each(["reviewer", "fact-checker", "regular"])(
            "refuses %s",
            async (user) => {
                const res = await send(method, path, user).send(body);
                expect(res.status).toBe(401);
                untouched();
            }
        );

        it("refuses a visitor", async () => {
            expect((await send(method, path).send(body)).status).toBe(403);
            untouched();
        });

        it("answers 400 to an unknown field", async () => {
            const res = await send(method, path, "m2m").send({
                ...body,
                usersId: [ID],
            });
            expect(res.status).toBe(400);
            untouched();
        });
    });

    it.each([
        ["members", { members: [] }],
        ["members", { members: Array(101).fill(member) }],
        ["members", { members: [{ ...member, wikidataId: "1" }] }],
        ["speeches", { speeches: Array(51).fill(speech) }],
        ["speeches", { speeches: [{ ...speech, startedAt: "2026-11-12" }] }],
        ["speeches", { speeches: [{ ...speech, sourceUrl: "javascript:x" }] }],
        [
            "speeches",
            {
                speeches: [
                    {
                        ...speech,
                        sentences: [{ ...speech.sentences[1], index: 0 }],
                    },
                ],
            },
        ],
        [
            "speeches",
            {
                speeches: [
                    {
                        ...speech,
                        sentences: [speech.sentences[1], speech.sentences[1]],
                    },
                ],
            },
        ],
        ["drafts", { ...draft, classification: "1" }],
        [
            "drafts",
            { ...draft, sources: [{ href: 'https://a.org/"onclick="x' }] },
        ],
    ])("answers 400 to a bad %s body (%#)", async (path, body) => {
        const method = path === "members" ? "put" : "post";
        const res = await send(method, path, "m2m").send(body);
        expect(res.status).toBe(400);
        untouched();
    });

    it("reports the outcome of each speech", async () => {
        const res = await send("post", "speeches", "m2m").send({
            speeches: [speech],
        });
        expect(res.body).toEqual({
            results: [
                { house: "senado", externalId: "s-1", status: "created" },
            ],
        });
    });

    it("reads are public, cached and defaulted", async () => {
        const res = await get("members?q=jo%C3%A3o&_=1");
        expect(res.status).toBe(200);
        expect(res.headers["cache-control"]).toContain("max-age=60");
        expect(reads.listMembers).toHaveBeenCalledWith({
            page: 0,
            pageSize: 24,
            q: "joão",
            inOffice: true,
        });
        await get("members?inOffice=all");
        expect(reads.listMembers.mock.calls[1][0].inOffice).toBeUndefined();
        await get("stats?from=2026-11-01&to=2026-11-30");
        expect(reads.getStats.mock.calls[0][0].to.toISOString()).toBe(
            "2026-12-01T02:59:59.999Z"
        );
        await get(`members/by-personality/${ID}`);
        expect(reads.getByPersonality).toHaveBeenCalledWith(ID, 0, 10);
    });

    it.each([
        "members?pageSize=101",
        "members?house=stf",
        "members?q[$ne]=x",
        "stats?from=ontem",
        "members/by-personality/abc",
        `members/by-personality/${ID}?page=-1`,
    ])("answers 400 to GET %s", async (path) => {
        expect((await get(path)).status).toBe(400);
    });

    it.each(["members", "stats", `members/by-personality/${ID}`])(
        "GET %s answers 404 while the flag is off",
        async (path) => {
            flags.isEnableCongressPages.mockReturnValue(false);
            expect((await get(path)).status).toBe(404);
        }
    );
});
