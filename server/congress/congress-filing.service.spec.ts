import { ConflictException, NotFoundException } from "@nestjs/common";
import { CongressFilingService } from "./congress-filing.service";
import type { DraftRecord } from "./pipeline/types";

const URL = "https://www.camara.leg.br/discurso/1";
const PARAGRAPHS = [
    ["Sr. Presidente, bom dia.", "O PIB cresceu 3%."],
    ["Obrigado."],
];

const speechDoc = (extra: Record<string, unknown> = {}) => ({
    _id: "s1",
    house: "camara",
    externalId: "sp-1",
    memberExternalId: "1",
    memberName: "Fulana",
    party: "ABC",
    state: "SP",
    startedAt: new Date("2026-11-12T17:32:00Z"),
    sourceUrl: URL,
    paragraphs: PARAGRAPHS,
    sentences: [{ index: 1, text: "O PIB cresceu 3%.", score: 0.9 }],
    pipelineVersion: "v1",
    ...extra,
});

const draft = (extra: Partial<DraftRecord> = {}): DraftRecord => ({
    house: "camara",
    speechExternalId: "sp-1",
    sentenceIndex: 1,
    questions: ["Quanto o PIB cresceu?"],
    report: "O IBGE registrou 2,9%.",
    classification: "trustworthy-but",
    sources: [
        {
            href: "https://ibge.gov.br/pib",
            title: "Contas nacionais",
            field: "report",
            quotedText: "2,9%",
        },
    ],
    draftedBy: "drafter-v1",
    ...extra,
});

const claimDoc = (extra: Record<string, unknown> = {}) => ({
    _id: "c1",
    personalities: [{ _id: "p1" }],
    sources: [{ href: URL }],
    content: PARAGRAPHS.map((sentences, p) => ({
        data_hash: `p${p}`,
        content: sentences.map((content, s) => ({
            data_hash: `h${p}${s}`,
            content,
        })),
    })),
    ...extra,
});

const build = ({
    speech = speechDoc() as any,
    member = { personality: "p1" } as any,
    active = true,
    filed = null as any,
    reserved = true,
    inserted = true,
    task = undefined as any,
    claim = claimDoc() as any,
    sameTitle = null as any,
} = {}) => {
    const congress = {
        findSpeech: vi.fn(async () => speech),
        findMember: vi.fn(async () => member),
        isActivePersonality: vi.fn(async () => active),
        findFiledDraft: vi.fn(async () => filed),
        reserveForClaim: vi.fn(async () => (reserved ? speech : null)),
        releaseReservation: vi.fn(async () => undefined),
        setClaim: vi.fn(async () => undefined),
        recordFiledDraft: vi.fn(async () => undefined),
    };
    const claims = {
        create: vi.fn(async (_claim: any): Promise<any> => ({ _id: "c1" })),
        getById: vi.fn(async () => {
            if (!claim) throw new NotFoundException();
            return claim;
        }),
        getByPersonalityIdAndClaimSlug: vi.fn(async () => {
            if (!sameTitle) throw new NotFoundException();
            return sameTitle;
        }),
    };
    const queue = {
        enqueueUnassigned: vi.fn(async (_task: any) => inserted),
        findOldest: vi.fn(async () => (task ? [task] : [])),
    };
    const service = new CongressFilingService(
        congress as any,
        claims as any,
        queue as any
    );
    return { congress, claims, queue, service };
};

describe("CongressFilingService", () => {
    it("creates the claim from the segmented speech and queues only that sentence", async () => {
        const { service, claims, queue, congress } = build();
        await expect(service.file(draft())).resolves.toEqual({
            claimId: "c1",
            dataHash: "h01",
            created: true,
        });
        expect(claims.create).toHaveBeenCalledWith({
            title: "Discurso de Fulana na Câmara em 12/11/2026, 14h32",
            segmentedContent: PARAGRAPHS,
            contentModel: "Speech",
            date: "2026-11-12T17:32:00.000Z",
            personalities: ["p1"],
            sources: [URL],
            nameSpace: "main",
        });
        expect(congress.setClaim).toHaveBeenCalledWith("s1", "c1");
        expect(queue.enqueueUnassigned).toHaveBeenCalledTimes(1);
    });

    it("queues an unassigned task that names nobody, with the form filled in", async () => {
        const { service, queue } = build();
        await service.file(draft());
        const task = queue.enqueueUnassigned.mock.calls[0][0];
        expect(task).toMatchObject({
            data_hash: "h01",
            target: "c1",
            nameSpace: "main",
            reportModel: "Fact-checking",
            reviewTaskType: "Claim",
            origin: "automated_monitoring",
        });
        expect(task.machine.value).toBe("unassigned");
        const { reviewData, review } = task.machine.context;
        expect(reviewData.usersId).toEqual([]);
        expect(reviewData.reviewerId).toBeNull();
        expect(reviewData.crossCheckerId).toBeNull();
        expect(review.personality).toBe("p1");
        expect(reviewData.classification).toBe("trustworthy-but");
        expect(reviewData.report).toMatch(/^O IBGE registrou {{.+\|2,9%}}\.$/);
        expect(reviewData.visualEditor.type).toBe("doc");
        expect(reviewData.sources.map((s: any) => s.href).sort()).toEqual([
            "https://ibge.gov.br/pib",
            URL,
        ]);
    });

    it("answers a repeated request without doing anything", async () => {
        const filed = { claimId: "c1", dataHash: "h01" };
        const { service, queue, claims } = build({ filed });
        await expect(service.file(draft())).resolves.toEqual({
            ...filed,
            created: false,
        });
        expect(claims.create).not.toHaveBeenCalled();
        expect(queue.enqueueUnassigned).not.toHaveBeenCalled();
    });

    it("reuses the claim for the next sentence", async () => {
        const { service, claims } = build({
            speech: speechDoc({ claimId: "c1" }),
        });
        await service.file(draft());
        expect(claims.create).not.toHaveBeenCalled();
    });

    it.each([
        ["an unknown speech", { speech: null }, {}, 404],
        ["a sentence that is not checkable", {}, { sentenceIndex: 0 }, 400],
        ["an unlinked member", { member: {} }, {}, 409],
        ["an unknown member", { member: null }, {}, 409],
        ["a deleted personality", { active: false }, {}, 409],
        [
            "a passage that is not in the text",
            {},
            {
                sources: [
                    { href: URL, field: "report" as const, quotedText: "nada" },
                ],
            },
            400,
        ],
        ["markup in the text", {}, { report: "<b>oi</b>" }, 400],
        [
            "one passage linked twice",
            {},
            {
                sources: [1, 2].map((n) => ({
                    href: `https://example.org/${n}`,
                    field: "report" as const,
                    quotedText: "2,9%",
                })),
            },
            400,
        ],
    ])(
        "refuses %s before creating a claim",
        async (_case, options, extra, status) => {
            const { service, claims, queue } = build(options as any);
            await expect(service.file(draft(extra))).rejects.toMatchObject({
                status,
            });
            expect(claims.create).not.toHaveBeenCalled();
            expect(queue.enqueueUnassigned).not.toHaveBeenCalled();
        }
    );

    it("refuses when the claim is gone or its text was edited", async () => {
        const gone = build({ claim: null });
        await expect(gone.service.file(draft())).rejects.toMatchObject({
            status: 409,
        });
        const edited = claimDoc();
        edited.content[0].content[1].content = "O PIB cresceu 4%.";
        const { service, queue } = build({ claim: edited });
        await expect(service.file(draft())).rejects.toMatchObject({
            status: 409,
        });
        expect(queue.enqueueUnassigned).not.toHaveBeenCalled();
    });

    it("does not take over a task a person already has on the sentence", async () => {
        const { service, congress } = build({
            inserted: false,
            task: { target: "c1" },
        });
        await expect(service.file(draft())).rejects.toMatchObject({
            status: 409,
        });
        expect(congress.recordFiledDraft).not.toHaveBeenCalled();
    });

    it("finishes an earlier request that died after queueing", async () => {
        const { service, congress } = build({
            inserted: false,
            task: { target: "c1", origin: "automated_monitoring" },
        });
        await service.file(draft());
        expect(congress.recordFiledDraft).toHaveBeenCalled();
    });

    it("adopts the claim an earlier request created for the same speech", async () => {
        const { service, claims, congress } = build({ sameTitle: claimDoc() });
        claims.create.mockRejectedValueOnce(new ConflictException());
        await service.file(draft());
        expect(claims.create).toHaveBeenCalledTimes(1);
        expect(congress.setClaim).toHaveBeenCalledWith("s1", "c1");
    });

    it("numbers the title when another speech has it", async () => {
        const { service, claims } = build({
            sameTitle: claimDoc({ sources: [{ href: "https://other" }] }),
        });
        claims.create.mockRejectedValueOnce(new ConflictException());
        await service.file(draft());
        expect(claims.create.mock.calls[1][0].title).toBe(
            "Discurso de Fulana na Câmara em 12/11/2026, 14h32 (2)"
        );
    });

    it("releases the speech when the claim cannot be created", async () => {
        const { service, claims, congress } = build();
        claims.create.mockRejectedValueOnce(new Error("boom"));
        await expect(service.file(draft())).rejects.toThrow("boom");
        expect(congress.releaseReservation).toHaveBeenCalledWith("s1");
    });

    it("asks to retry while another request creates the claim", async () => {
        const { service } = build({ reserved: false });
        await expect(service.file(draft())).rejects.toMatchObject({
            status: 409,
        });
    });
});
