import { Model } from "mongoose";
import { Test, TestingModule } from "@nestjs/testing";
import { getModelToken } from "@nestjs/mongoose";
import { MongoVerificationRequestService } from "./mongo/verification-request.service";
import { VerificationRequestDocument } from "./mongo/schemas/verification-request.schema";

import { HistoryService } from "../history/history.service";
import { AiTaskService } from "../ai-task/ai-task.service";
import { EMBEDDINGS_PROVIDER } from "../llm/llm.tokens";
import {
    createFakeVerificationRequest,
    mockQuery,
    mockVerificationRequestModel,
} from "../mocks/VerificationRequestMock";

const mockSourceService = {
    getSourceByHref: vi.fn(),
};

const mockTopicService = {
    findOrCreateTopic: vi.fn(),
};

describe("MongoVerificationRequestService (Unit)", () => {
    let testingModule: TestingModule;
    let service: MongoVerificationRequestService;
    let model: Model<VerificationRequestDocument>;

    beforeAll(async () => {
        testingModule = await Test.createTestingModule({
            providers: [
                MongoVerificationRequestService,
                {
                    provide: getModelToken("VerificationRequest"),
                    useValue: mockVerificationRequestModel,
                },
                {
                    provide: "REQUEST",
                    useValue: { user: { id: "test-user" } },
                },
                { provide: "SourceService", useValue: mockSourceService },
                { provide: "GroupService", useValue: {} },
                { provide: HistoryService, useValue: {} },
                { provide: AiTaskService, useValue: {} },
                { provide: "TopicService", useValue: mockTopicService },
                { provide: "PersonalityService", useValue: {} },
                {
                    provide: EMBEDDINGS_PROVIDER,
                    useValue: {
                        getEmbeddings: () => ({ embedQuery: vi.fn() }),
                    },
                },
            ],
        }).compile();

        model = testingModule.get<Model<VerificationRequestDocument>>(
            getModelToken("VerificationRequest")
        );
    });

    beforeEach(async () => {
        service = await testingModule.resolve<MongoVerificationRequestService>(
            MongoVerificationRequestService
        );

        vi.clearAllMocks();
    });

    it("should be defined", () => {
        expect(service).toBeDefined();
    });

    describe("findBySourceUrl", () => {
        const fakeSourceId = "507f1f77bcf86cd799439011";
        const fakeSource = {
            _id: fakeSourceId,
            href: "https://example.com/article",
        };

        it("should return empty array when no matching source exists", async () => {
            mockSourceService.getSourceByHref.mockResolvedValue(null);

            const result = await service.findBySourceUrl(
                "https://nonexistent.com"
            );

            expect(result).toEqual([]);
            expect(mockSourceService.getSourceByHref).toHaveBeenCalledWith(
                "https://nonexistent.com"
            );
            expect(mockVerificationRequestModel.find).not.toHaveBeenCalled();
        });

        it("should return matching verification requests when source is found", async () => {
            const fakeVRs = [
                createFakeVerificationRequest({
                    source: [fakeSourceId] as any,
                }),
            ];
            mockSourceService.getSourceByHref.mockResolvedValue(fakeSource);
            mockQuery.exec.mockResolvedValue(fakeVRs);

            const result = await service.findBySourceUrl(
                "https://example.com/article"
            );

            expect(mockSourceService.getSourceByHref).toHaveBeenCalledWith(
                "https://example.com/article"
            );
            expect(mockVerificationRequestModel.find).toHaveBeenCalledWith(
                { source: fakeSourceId },
                { embedding: 0 }
            );
            expect(mockQuery.sort).toHaveBeenCalledWith({ date: -1 });
            expect(mockQuery.limit).toHaveBeenCalledWith(10);
            expect(mockQuery.exec).toHaveBeenCalled();
            expect(result).toEqual(fakeVRs);
        });

        it("should use default pageSize of 10 when not provided", async () => {
            mockSourceService.getSourceByHref.mockResolvedValue(fakeSource);
            mockQuery.exec.mockResolvedValue([]);

            await service.findBySourceUrl("https://example.com/article");

            expect(mockQuery.limit).toHaveBeenCalledWith(10);
        });

        it("should respect custom pageSize option", async () => {
            mockSourceService.getSourceByHref.mockResolvedValue(fakeSource);
            mockQuery.exec.mockResolvedValue([]);

            await service.findBySourceUrl("https://example.com/article", {
                pageSize: 5,
            });

            expect(mockQuery.limit).toHaveBeenCalledWith(5);
        });
    });
    describe("updateFieldByAiTask (impactArea)", () => {
        const targetId = "507f1f77bcf86cd799439011";
        const params = { targetId, field: "impactArea" };
        let mockFindByIdAndUpdate: any;

        beforeEach(() => {
            (mockVerificationRequestModel as any).findById = vi
                .fn()
                .mockResolvedValue({
                    id: targetId,
                    stateFingerprints: new Map(),
                });
            mockFindByIdAndUpdate = vi.fn().mockReturnValue({
                exec: vi.fn().mockResolvedValue({ id: targetId }),
            });
            (mockVerificationRequestModel as any).findByIdAndUpdate =
                mockFindByIdAndUpdate;
            mockTopicService.findOrCreateTopic.mockImplementation(
                async (area) => ({ _id: `topic-${area.slug}` })
            );
            vi.spyOn(service as any, "trackStateTransition").mockResolvedValue(
                undefined
            );
            vi.spyOn(service as any, "updateProgress").mockResolvedValue(
                undefined
            );
            vi.spyOn(
                service as any,
                "revalidateAndRunMissingStatesWithParallel"
            ).mockResolvedValue(undefined);
        });

        it("stores the listed area the AI result refers to", async () => {
            await service.updateFieldByAiTask(params, {
                name: "Saúde e Bem-Estar",
            });

            expect(mockTopicService.findOrCreateTopic).toHaveBeenCalledWith(
                expect.objectContaining({ slug: "saude" })
            );
            expect(mockFindByIdAndUpdate.mock.calls[0][1].$set.impactArea).toBe(
                "topic-saude"
            );
        });

        it("falls back to the default area when the result is outside the list", async () => {
            await service.updateFieldByAiTask(params, {
                name: "Design de interiores",
            });

            expect(mockTopicService.findOrCreateTopic).toHaveBeenCalledWith(
                expect.objectContaining({ slug: "outros" })
            );
            expect(mockFindByIdAndUpdate.mock.calls[0][1].$set.impactArea).toBe(
                "topic-outros"
            );
        });
    });

    describe("updateFieldByAiTask (identifiedData unmatched names)", () => {
        const targetId = "507f1f77bcf86cd799439011";
        const params = { targetId, field: "identifiedData" };
        const entry = (name: string) => ({
            name,
            wikidataId: "Q1",
            addedAt: new Date("2026-01-01"),
        });
        let findOneAndUpdate: any;
        let freshReads: any[];

        beforeEach(() => {
            freshReads = [];
            (mockVerificationRequestModel as any).findById = vi.fn(() => {
                const query: any = Promise.resolve({
                    id: targetId,
                    stateFingerprints: new Map(),
                });
                query.select = () => ({
                    lean: async () => freshReads.shift(),
                });
                return query;
            });
            findOneAndUpdate = vi.fn();
            (mockVerificationRequestModel as any).findOneAndUpdate =
                findOneAndUpdate;
            vi.spyOn(service as any, "trackStateTransition").mockResolvedValue(
                undefined
            );
            vi.spyOn(service as any, "updateProgress").mockResolvedValue(
                undefined
            );
            vi.spyOn(
                service as any,
                "revalidateAndRunMissingStatesWithParallel"
            ).mockResolvedValue(undefined);
        });

        it("writes with a filter on the unmatched list it read", async () => {
            const read = [entry("Ana")];
            freshReads.push({ unmatchedPersonalities: read });
            findOneAndUpdate.mockReturnValue({
                exec: vi.fn().mockResolvedValue({ id: targetId }),
            });

            await service.updateFieldByAiTask(params, { personalities: [] });

            expect(findOneAndUpdate).toHaveBeenCalledTimes(1);
            expect(findOneAndUpdate.mock.calls[0][0]).toEqual({
                _id: targetId,
                unmatchedPersonalities: read,
            });
        });

        it("rereads and retries when a concurrent write changed the list", async () => {
            const first = [entry("Ana")];
            const second = [entry("Ana"), entry("Bia")];
            freshReads.push(
                { unmatchedPersonalities: first },
                { unmatchedPersonalities: second }
            );
            findOneAndUpdate
                .mockReturnValueOnce({
                    exec: vi.fn().mockResolvedValue(null),
                })
                .mockReturnValueOnce({
                    exec: vi.fn().mockResolvedValue({ id: targetId }),
                });

            await service.updateFieldByAiTask(params, { personalities: [] });

            expect(findOneAndUpdate).toHaveBeenCalledTimes(2);
            expect(
                findOneAndUpdate.mock.calls[0][0].unmatchedPersonalities
            ).toBe(first);
            expect(
                findOneAndUpdate.mock.calls[1][0].unmatchedPersonalities
            ).toBe(second);
        });

        it("fails after 3 lost attempts without storing the fingerprint", async () => {
            for (let i = 0; i < 3; i++) {
                freshReads.push({ unmatchedPersonalities: [entry("Ana")] });
            }
            findOneAndUpdate.mockReturnValue({
                exec: vi.fn().mockResolvedValue(null),
            });
            vi.spyOn(service as any, "handleStateError").mockResolvedValue(
                undefined
            );

            await expect(
                service.updateFieldByAiTask(params, { personalities: [] })
            ).rejects.toThrow();
            expect(findOneAndUpdate).toHaveBeenCalledTimes(3);
        });
    });
});
