import { Inject, Injectable } from "@nestjs/common";
import type {
    IStateEventService,
    StateEventEntry,
    StateEventRecord,
} from "../../interfaces/state-event.service.interface";
import { DRIZZLE } from "../../database/postgres/postgres.provider";
import type { DrizzleClient } from "../../database/postgres/connection";
import { buildStateEvent } from "../shared/state-event.rules";
import { stateEvent } from "./schema/state-event.schema";

@Injectable()
export class PostgresStateEventService implements IStateEventService {
    constructor(@Inject(DRIZZLE) private readonly db: DrizzleClient) {}

    getStateEventParams(
        claimId: string,
        type: string,
        draft?: boolean,
        taskId?: string | null
    ): StateEventEntry {
        return buildStateEvent(claimId, type, draft, taskId);
    }

    async createStateEvent(data: StateEventEntry): Promise<StateEventRecord> {
        const [row] = await this.db
            .insert(stateEvent)
            .values({
                claimId: String(data.claimId),
                type: data.type,
                taskId: data.taskId ? String(data.taskId) : null,
                draft: data.draft,
                date: data.date,
            })
            .returning();
        const { legacyObjectId, isDeleted, deletedAt, ...entry } = row;
        return { ...entry, _id: row.id };
    }
}
