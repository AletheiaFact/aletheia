import { Test } from "@nestjs/testing";
import dbConfig from "../config/db.config";
import { NotImplementedError } from "../database/errors";
import {
    congressReadServiceProvider,
    congressServiceProvider,
} from "./congress.provider";
import {
    PostgresCongressReadService,
    PostgresCongressService,
} from "./postgres/congress.service";

describe("congress on DB_TYPE=postgres", () => {
    const { type } = dbConfig;
    beforeAll(() => {
        (dbConfig as any).type = "postgres";
    });
    afterAll(() => {
        (dbConfig as any).type = type;
    });

    it("resolves without Mongoose models and reports it is not ported", async () => {
        const testingModule = await Test.createTestingModule({
            providers: [
                PostgresCongressService,
                PostgresCongressReadService,
                congressServiceProvider,
                congressReadServiceProvider,
            ],
        }).compile();
        await expect(
            testingModule.get("CongressReadService").getStats({})
        ).rejects.toBeInstanceOf(NotImplementedError);
        await expect(
            testingModule.get("CongressService").upsertSpeech({})
        ).rejects.toBeInstanceOf(NotImplementedError);
    });
});
