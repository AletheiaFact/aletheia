import "reflect-metadata";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { CreateReviewTaskDTO } from "./create-review-task.dto";
import { SaveDraftDTO } from "./save-draft.dto";
import { UpdateReviewTaskDTO } from "./update-review-task.dto";

const createBody = {
    machine: { context: {}, value: "assigned" },
    data_hash: "a".repeat(32),
    reportModel: "Fact-checking",
    recaptcha: "token",
    nameSpace: "main",
    target: "507f1f77bcf86cd799439011",
    reviewTaskType: "Claim",
};

// The global ValidationPipe's options (server/main.ts)
const failingProperties = async (cls: any, body: object) =>
    (
        await validate(plainToInstance(cls, body), {
            whitelist: true,
            forbidNonWhitelisted: true,
        })
    ).map((error) => error.property);

describe("stateHistory and stageDurations are not writable from a request body", () => {
    it.each([
        ["POST api/reviewtask", CreateReviewTaskDTO, createBody],
        ["PUT api/reviewtask/:data_hash", UpdateReviewTaskDTO, createBody],
        [
            "PUT api/reviewtask/save-draft/:data_hash",
            SaveDraftDTO,
            { machine: { context: {} } },
        ],
    ])("%s rejects them (400)", async (_route, dto, body) => {
        expect(await failingProperties(dto, body)).toEqual([]);
        expect(
            await failingProperties(dto, {
                ...body,
                stateHistory: [{ from: null, to: "published" }],
                stageDurations: { dwellMs: {} },
            })
        ).toEqual(["stateHistory", "stageDurations"]);
    });
});
