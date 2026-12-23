import { getModelToken } from "@nestjs/mongoose";
import { Model, Types } from "mongoose";
import request from "supertest";
import { TokenIdentityService } from "../auth/token-identity.service";
import { CaptchaService } from "../captcha/captcha.service";
import { FeatureFlagService } from "../feature-flag/feature-flag.service";
import { ViewService } from "../view/view.service";
import { WikidataService } from "../wikidata/wikidata.service";
import { AdminUserMock } from "./utils/AdminUserMock";
import { authState, m2mUser } from "./utils/McpTestHelper";
import {
    checkerUser,
    reviewerUser,
    useMcpQueueHelper,
    writerUser,
} from "./utils/McpQueueHelper";

const ADMIN = {
    isM2M: false,
    _id: AdminUserMock._id.toString(),
    role: { main: "admin" },
};

const DRAFTED = "A dívida pública passou de 80% do PIB em 2025.";
const PARAGRAPHS = [
    ["Sr. Presidente, o art. 5 é claro; todos sabem.", DRAFTED],
    ["O desemprego caiu para 6%.", "Muito obrigado."],
];

/**
 * The congress pipeline against the whole app and a real MongoDB: what the
 * worker sends, what a checker then finds, and what the public can see.
 */
describe("Congress pipeline (e2e)", () => {
    const { mcp, reviewTasks, callOk } = useMcpQueueHelper();
    let flag: any;

    const model = (name: string) =>
        mcp.app.get(getModelToken(name)) as Model<any>;
    const api = () => request(mcp.app.getHttpServer());

    beforeAll(async () => {
        vi.spyOn(
            mcp.app.get(TokenIdentityService),
            "resolveBearerToken"
        ).mockImplementation(async (token: unknown) =>
            token === "m2m" ? m2mUser() : token === "admin" ? ADMIN : null
        );
        // The prototype: modules that provide it themselves have their own.
        flag = vi.spyOn(FeatureFlagService.prototype, "isEnableCongressPages");
        // No call leaves the test for Google or Wikimedia.
        vi.spyOn(CaptchaService.prototype, "validate").mockResolvedValue(true);
        vi.spyOn(
            mcp.app.get(WikidataService),
            "fetchProperties"
        ).mockRejectedValue(new Error("offline"));
        await Promise.all(
            ["CongressMember", "CongressSpeech", "CongressDraft"].map((name) =>
                model(name).init()
            )
        );
    });
    beforeEach(() => flag.mockReturnValue(true));
    afterAll(() => flag.mockRestore());

    const send = (method: "put" | "post", path: string, body: object) =>
        api()
            [method](`/api/congress/${path}`)
            .set("Authorization", "Bearer m2m")
            .send(body);

    const member = (externalId: string, extra: object = {}) => ({
        house: "camara",
        externalId,
        name: `Deputada ${externalId}`,
        party: "ABC",
        state: "SP",
        inOffice: true,
        wikidataId: `Q9000${externalId}`,
        wikidataMatch: "house-id",
        ...extra,
    });
    const speech = (
        externalId: string,
        memberExternalId: string,
        extra: { paragraphs?: string[][]; [key: string]: unknown } = {}
    ) => {
        const paragraphs = (extra.paragraphs ?? PARAGRAPHS).map((p, i) =>
            // Unique text: a hash depends on nothing but the text.
            i === 0 ? [...p, `Discurso ${externalId}.`] : p
        );
        return {
            house: "camara",
            externalId,
            memberExternalId,
            memberName: `Deputada ${memberExternalId}`,
            party: "ABC",
            state: "SP",
            startedAt: "2026-11-12T14:32:00-03:00",
            publishedAt: new Date(Date.now() - 3600_000).toISOString(),
            sourceUrl: `https://www.camara.leg.br/discurso/${externalId}`,
            pipelineVersion: "v1",
            ...extra,
            paragraphs,
            sentences: paragraphs.flat().map((text, index) => ({
                index,
                text,
                score: text === DRAFTED ? 0.9 : 0.1,
                checkable: text === DRAFTED,
            })),
        };
    };
    const draft = (speechExternalId: string, extra: object = {}) => ({
        house: "camara",
        speechExternalId,
        sentenceIndex: 1,
        questions: ["Qual é a dívida em proporção do PIB?"],
        summary: "O dado oficial é outro.",
        report: "O Banco Central registrou 78,6%.",
        verification: "Consultamos o Banco Central.",
        classification: "false",
        sources: [
            {
                href: "https://www.bcb.gov.br/divida",
                field: "report",
                quotedText: "78,6%",
            },
        ],
        draftedBy: "e2e",
        ...extra,
    });

    const linkMember = async (externalId: string, extra: object = {}) => {
        const res = await send("put", "members", {
            members: [member(externalId, extra)],
        }).expect(200);
        return res.body.results[0];
    };
    /** Member, speech and one filed draft; the task's data_hash. */
    const fileOne = async (id: string) => {
        const { personality } = await linkMember(id);
        await send("post", "speeches", {
            speeches: [speech(`sp-${id}`, id)],
        }).expect(201);
        const res = await send("post", "drafts", draft(`sp-${id}`)).expect(201);
        return { ...res.body, personality } as {
            claimId: string;
            dataHash: string;
            personality: string;
        };
    };

    describe("authorization", () => {
        it.each([
            ["put", "members", { members: [member("1")] }],
            ["post", "speeches", { speeches: [speech("x", "1")] }],
            ["post", "drafts", draft("x")],
        ] as const)("%s %s refuses a visitor", async (method, path, body) => {
            await api()[method](`/api/congress/${path}`).send(body).expect(403);
        });
    });

    describe("members", () => {
        it("creates a personality once and links to it", async () => {
            const first = await linkMember("10");
            expect(first.status).toBe("linked");
            const again = await linkMember("10", { party: "XYZ" });
            expect(again).toEqual(first);
            expect(
                await model("Personality").countDocuments({
                    wikidata: "Q900010",
                })
            ).toBe(1);
            expect(
                await model("CongressMember")
                    .findOne({ externalId: "10" })
                    .lean()
            ).toMatchObject({ party: "XYZ" });
        });

        it("never links to, or changes, a namesake", async () => {
            const names = { "11": "Q555", "12": undefined };
            for (const [id, wikidata] of Object.entries(names)) {
                const before = await model("Personality").create({
                    name: `Deputada ${id}`,
                    slug: `deputada-${id}`,
                    description: "Outra pessoa",
                    ...(wikidata && { wikidata }),
                });
                expect(await linkMember(id)).toMatchObject({
                    status: "conflict",
                });
                const after = await model("Personality").findById(before._id);
                expect(after.toObject()).toEqual(before.toObject());
            }
        });

        it("does not restore a deleted personality or unhide a hidden one", async () => {
            const { insertedIds } = await model(
                "Personality"
            ).collection.insertMany([
                {
                    name: "D",
                    slug: "d",
                    description: "d",
                    wikidata: "Q900013",
                    isDeleted: true,
                    isHidden: false,
                },
                {
                    name: "H",
                    slug: "h",
                    description: "h",
                    wikidata: "Q900014",
                    isDeleted: false,
                    isHidden: true,
                },
            ] as any);
            expect(await linkMember("13")).toMatchObject({
                status: "conflict",
                reason: "personality-deleted",
            });
            expect(await linkMember("14")).toMatchObject({ status: "linked" });
            const stored = await model("Personality")
                .collection.find({
                    _id: { $in: Object.values(insertedIds) as any },
                })
                .sort({ name: 1 })
                .toArray();
            expect(stored.map((p) => [p.isDeleted, p.isHidden])).toEqual([
                [true, false],
                [false, true],
            ]);

            // Hidden: listed as a member, but with no link and no checks.
            const { body } = await api()
                .get(`/api/congress/members/by-personality/${insertedIds[1]}`)
                .expect(200);
            expect(body.member).toBeNull();
        });
    });

    describe("speeches", () => {
        const upsert = async (body: object) =>
            (await send("post", "speeches", { speeches: [body] }).expect(201))
                .body.results[0].status;

        it("is idempotent, updates on a change and keeps only checkable sentences", async () => {
            const original = speech("sp-20", "20");
            expect(await upsert(original)).toBe("created");
            expect(await upsert(original)).toBe("unchanged");
            expect(await upsert({ ...original, pipelineVersion: "v2" })).toBe(
                "updated"
            );
            const [stored] = await model("CongressSpeech")
                .find({ externalId: "sp-20" })
                .lean();
            expect(stored).toMatchObject({
                pipelineVersion: "v2",
                sentenceCount: 5,
                checkableCount: 1,
                paragraphs: original.paragraphs,
                sentences: [{ index: 1, text: DRAFTED, score: 0.9 }],
            });
        });

        it("stores one of many concurrent copies", async () => {
            const body = speech("sp-21", "20");
            const statuses = await Promise.all(
                Array.from({ length: 5 }, () => upsert(body))
            );
            expect(statuses.filter((s) => s === "created")).toHaveLength(1);
            expect(
                await model("CongressSpeech").countDocuments({
                    externalId: "sp-21",
                })
            ).toBe(1);
        });

        it("keeps the text a claim was made from", async () => {
            await fileOne("22");
            const original: any = await model("CongressSpeech")
                .findOne({ externalId: "sp-22" })
                .lean();
            const changed = speech("sp-22", "22", {
                paragraphs: [["Texto novo.", DRAFTED]],
                publishedAt: original.publishedAt.toISOString(),
            });
            expect(await upsert(changed)).toBe("locked");
            const same = speech("sp-22", "22", {
                party: "NOVO-NOME",
                publishedAt: original.publishedAt.toISOString(),
            });
            expect(await upsert(same)).toBe("updated");
            const after: any = await model("CongressSpeech")
                .findOne({ externalId: "sp-22" })
                .lean();
            expect(after.paragraphs).toEqual(original.paragraphs);
            expect(after.party).toBe("NOVO-NOME");
        });
    });

    describe("drafts", () => {
        it("stores the speech as one claim, split as sent, and queues one sentence", async () => {
            const { claimId, dataHash } = await fileOne("30");
            const claim: any = await model("Claim").findById(claimId).lean();
            const revision: any = await model("ClaimRevision")
                .findById(claim.latestRevision)
                .populate("content")
                .lean();
            expect(revision.title).toBe(
                "Discurso de Deputada 30 na Câmara em 12/11/2026, 14h32"
            );
            expect(revision.date.toISOString()).toBe(
                "2026-11-12T17:32:00.000Z"
            );
            expect(
                revision.content[0].content.map((p: any) =>
                    p.content.map((s: any) => s.content)
                )
            ).toEqual(speech("sp-30", "30").paragraphs);
            const sources = await model("Source")
                .find({ targetId: new Types.ObjectId(claimId) })
                .lean();
            expect(sources.map((s: any) => s.href)).toEqual([
                "https://www.camara.leg.br/discurso/sp-30",
            ]);

            const tasks = await reviewTasks().find({ target: claimId }).lean();
            expect(tasks).toHaveLength(1);
            expect(tasks[0]).toMatchObject({
                data_hash: dataHash,
                origin: "automated_monitoring",
                machine: {
                    value: "unassigned",
                    context: {
                        reviewData: {
                            usersId: [],
                            reviewerId: null,
                            crossCheckerId: null,
                        },
                    },
                },
            });
        });

        it("files the same draft once, however often it is sent", async () => {
            await linkMember("31");
            await send("post", "speeches", {
                speeches: [speech("sp-31", "31")],
            });
            const responses = await Promise.all(
                Array.from({ length: 4 }, () =>
                    send("post", "drafts", draft("sp-31"))
                )
            );
            for (const { status } of responses) {
                // 409: another request was creating the claim; retried below.
                expect([201, 409]).toContain(status);
            }
            const { body } = await send(
                "post",
                "drafts",
                draft("sp-31")
            ).expect(201);
            expect(body.created).toBe(false);
            expect(
                await model("Claim").countDocuments({
                    slug: /^discurso-de-deputada-31-/,
                })
            ).toBe(1);
            expect(
                await reviewTasks().countDocuments({ target: body.claimId })
            ).toBe(1);
        });

        it("refuses a member with no linked personality", async () => {
            await linkMember("32", { wikidataMatch: "name-and-birth" });
            await send("post", "speeches", {
                speeches: [speech("sp-32", "32")],
            });
            await send("post", "drafts", draft("sp-32")).expect(409);
        });

        it("titles two speeches of the same minute apart", async () => {
            const { claimId } = await fileOne("33");
            await send("post", "speeches", {
                speeches: [speech("sp-33b", "33")],
            });
            const { body } = await send(
                "post",
                "drafts",
                draft("sp-33b")
            ).expect(201);
            expect(body.claimId).not.toBe(claimId);
            const claim: any = await model("Claim")
                .findById(body.claimId)
                .lean();
            expect(claim.slug).toMatch(/-2$/);
        });
    });

    describe("a checker taking the task", () => {
        const expectDraft = (reviewData: any) => {
            expect(reviewData.summary).toBe("O dado oficial é outro.");
            expect(reviewData.report).toMatch(/{{.+\|78,6%}}/);
            expect(reviewData.classification).toBe("false");
            expect(reviewData.questions).toHaveLength(1);
            expect(reviewData.sources).toHaveLength(2);
            expect(reviewData.visualEditor.type).toBe("doc");
        };

        it("finds the draft over MCP, and people still do every step", async () => {
            // The queue is oldest first: leave only this task in it.
            await reviewTasks().deleteMany({ "machine.value": "unassigned" });
            const { dataHash, personality } = await fileOne("40");
            const visible = async () =>
                (
                    await api()
                        .get(
                            `/api/congress/members/by-personality/${personality}`
                        )
                        .expect(200)
                ).body;

            authState.user = writerUser();
            const { task } = await callOk("next_review_task");
            expect(task.dataHash).toBe(dataHash);
            const stored: any = await reviewTasks()
                .findOne({ data_hash: dataHash })
                .lean();
            expectDraft(stored.machine.context.reviewData);

            // Nothing about the draft is public until it is published.
            const before = await visible();
            expect(before.member).toMatchObject({
                name: "Deputada 40",
                speechCount: 1,
                checkedCount: 0,
            });
            expect(before.checks).toEqual({
                data: [],
                total: 0,
                totalPages: 0,
            });
            expect(JSON.stringify(before)).not.toContain("dado oficial");

            await callOk("submit_report", { dataHash, sendToCrossCheck: true });
            authState.user = checkerUser();
            await callOk("claim_cross_check");
            await callOk("submit_cross_check", {
                dataHash,
                classification: "false",
                comment: "Confere.",
            });
            authState.user = reviewerUser();
            await callOk("claim_review_task");
            await callOk("publish_review_task", { dataHash });

            const after = await visible();
            expect(after.member.checkedCount).toBe(1);
            expect(after.checks.data).toEqual([
                expect.objectContaining({
                    data_hash: dataHash,
                    sentence: DRAFTED,
                    classification: "false",
                    date: "2026-11-12T17:32:00.000Z",
                    reportHref: `/personality/deputada-40/claim/discurso-de-deputada-40-na-camara-em-12112026-14h32/sentence/${dataHash}`,
                    speechUrl: "https://www.camara.leg.br/discurso/sp-40",
                    party: "ABC",
                    state: "SP",
                }),
            ]);

            await model("ClaimReview").updateOne(
                { data_hash: dataHash },
                { $set: { isHidden: true } }
            );
            const hidden = await visible();
            expect(hidden.checks.data).toEqual([]);
            expect(hidden.member.checkedCount).toBe(0);
        });

        it("finds the draft after assigning it from the web form", async () => {
            const { claimId, dataHash } = await fileOne("41");
            await api()
                .post("/api/reviewtask")
                .set("Authorization", "Bearer admin")
                .send({
                    data_hash: dataHash,
                    reportModel: "Fact-checking",
                    reviewTaskType: "Claim",
                    nameSpace: "main",
                    target: claimId,
                    recaptcha: "test",
                    machine: {
                        value: { assigned: "undraft" },
                        context: {
                            reviewData: {
                                usersId: [ADMIN._id],
                                summary: "",
                                classification: "",
                                questions: [],
                                report: "",
                                verification: "",
                                sources: [],
                                reviewerId: null,
                                crossCheckerId: null,
                            },
                            review: { personality: "", targetId: claimId },
                        },
                    },
                })
                .expect(201);
            const stored: any = await reviewTasks()
                .findOne({ data_hash: dataHash })
                .lean();
            expect(stored.machine.value).toEqual({ assigned: "undraft" });
            expect(stored.origin).toBe("automated_monitoring");
            expect(
                stored.machine.context.reviewData.usersId.map(String)
            ).toEqual([ADMIN._id]);
            expectDraft(stored.machine.context.reviewData);
        });

        it("can list only the pipeline's tasks", async () => {
            await fileOne("42");
            const list = async (query: string) =>
                (
                    await api()
                        .get(
                            `/api/reviewtask?page=0&pageSize=100&order=asc&value=unassigned&reviewTaskType=Claim${query}`
                        )
                        .set("Authorization", "Bearer admin")
                        .expect(200)
                ).body.totalTasks;
            const all = await list("");
            await callOk("create_claim", {
                title: `Digitada à mão ${Date.now()}`,
                content: "Uma frase digitada por uma pessoa.",
                date: new Date().toISOString(),
                sources: [`https://example.org/${Date.now()}`],
                personalityId: String(
                    (
                        await model("CongressMember")
                            .findOne({ externalId: "42" })
                            .lean()
                    ).personality
                ),
            });
            expect(await list("")).toBe(all + 1);
            expect(await list("&origin=automated_monitoring")).toBe(all);
        });

        it("is not shown the draft on the public sentence page", async () => {
            const { dataHash } = await fileOne("43");
            const render = vi
                .spyOn(mcp.app.get(ViewService), "render")
                .mockImplementation(async (_req: any, res: any) => res.end());
            await api().get(
                `/personality/deputada-43/claim/discurso-de-deputada-43-na-camara-em-12112026-14h32/sentence/${dataHash}`
            );
            const [, , page, props] = render.mock.calls[0] as any[];
            render.mockRestore();
            expect(page).toBe("/claim-review");
            expect(props.reviewTask.data_hash).toBe(dataHash);
            expect(JSON.stringify(props)).not.toMatch(/dado oficial|78,6%/);
        });
    });

    describe("public reads", () => {
        it("lists members with filters and totals", async () => {
            await linkMember("50", { name: "Ângela Exemplo", state: "AC" });
            await linkMember("51", { name: "Zé Exemplo", inOffice: false });
            const { body } = await api()
                .get("/api/congress/members?q=angela")
                .expect(200);
            expect(body).toMatchObject({ total: 1, totalPages: 1 });
            expect(body.data[0]).toMatchObject({
                name: "Ângela Exemplo",
                state: "AC",
                personality: { slug: "angela-exemplo" },
                speechCount: 0,
                checkedCount: 0,
            });
            expect(body.states).toEqual(expect.arrayContaining(["AC", "SP"]));

            const names = async (query: string) =>
                (
                    await api().get(`/api/congress/members?q=exemplo${query}`)
                ).body.data.map((m: any) => m.name);
            expect(await names("")).toEqual(["Ângela Exemplo"]);
            expect(await names("&inOffice=all")).toEqual([
                "Ângela Exemplo",
                "Zé Exemplo",
            ]);
        });

        it("measures coverage and party balance over a period", async () => {
            await linkMember("60");
            const at = { startedAt: "2020-03-10T23:30:00-03:00" };
            await send("post", "speeches", {
                speeches: [
                    speech("sp-60", "60", at),
                    speech("sp-61", "60", { ...at, party: "XYZ" }),
                    speech("sp-62", "60", {
                        ...at,
                        party: "XYZ",
                        publishedAt: "2020-03-11T10:00:00-03:00",
                    }),
                    speech("sp-63", "60", {
                        ...at,
                        party: "XYZ",
                        publishedAt: undefined,
                    }),
                ],
            }).expect(201);
            await send("post", "drafts", draft("sp-60")).expect(201);
            const { body } = await api()
                .get("/api/congress/stats?from=2020-03-10&to=2020-03-10")
                .expect(200);
            expect(body).toMatchObject({
                speeches: 4,
                processed: 4,
                withPublishedAt: 3,
                processedWithin24h: 2,
                checkable: 4,
                filed: 1,
                rows: [
                    {
                        party: "XYZ",
                        speeches: 3,
                        speechShare: 0.75,
                        selected: 0,
                        gap: -0.75,
                    },
                    { party: "ABC", selected: 1, selectedShare: 1, gap: 0.75 },
                ],
            });
        });

        it("renders the page, and hides everything while the flag is off", async () => {
            const render = vi
                .spyOn(mcp.app.get(ViewService), "render")
                .mockImplementation(async (_req: any, res: any) => res.end());
            await api().get("/congresso").expect(200);
            expect(render.mock.calls[0][2]).toBe("/congress-page");

            flag.mockReturnValue(false);
            const page = await api().get("/congresso");
            expect(page.status).not.toBe(200);
            expect(render).toHaveBeenCalledTimes(1);
            await api().get("/api/congress/members").expect(404);
            await api().get("/api/congress/stats").expect(404);
            render.mockRestore();
        });
    });
});
