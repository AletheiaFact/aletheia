import type { StateEvent } from "../state-event/mongo/schemas/state-event.schema";

/** Backend-neutral surface of the state-event service (foundation doc §4.1). */
export type IStateEventService = {
    getStateEventParams(
        claimId: string,
        type: string,
        draft?: boolean,
        taskId?: string | null
    ): any;
    createStateEvent(data: Partial<StateEvent>): Promise<any>;
};
