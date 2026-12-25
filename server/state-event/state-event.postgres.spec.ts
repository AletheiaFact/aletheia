import { PostgresStateEventService } from "./postgres/state-event.service";
import { stateEvent } from "./postgres/schema/state-event.schema";
import { TypeModel } from "./types/state-event.enums";
import { getTestDrizzle, resetTestDrizzle } from "../tests/postgres-setup";

describe.skipIf(process.env.DB_TYPE !== "postgres")(
    "state-event postgres-only",
    () => {
        // The Mongo schema declares the ids as Mixed and stores any value.
        it("createStateEvent rejects a malformed claim id", async () => {
            await resetTestDrizzle();
            const db = await getTestDrizzle();
            const service = new PostgresStateEventService(db);
            await expect(
                service.createStateEvent(
                    service.getStateEventParams("nope", TypeModel.Claim)
                )
            ).rejects.toThrow();
            expect(await db.select().from(stateEvent)).toEqual([]);
        });
    }
);
