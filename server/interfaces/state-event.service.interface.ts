import type { EntityRef } from "./entity-ref.type";

export type StateEventEntry = {
    claimId: EntityRef;
    type: string;
    taskId?: EntityRef | null;
    draft: boolean;
    date: Date;
};

export type StateEventRecord = Omit<StateEventEntry, "date"> & {
    _id: EntityRef;
    date: unknown;
};

/** Backend-neutral surface of the state-event service (foundation doc §4.1). */
export type IStateEventService = {
    getStateEventParams(
        claimId: string,
        type: string,
        draft?: boolean,
        taskId?: string | null
    ): StateEventEntry;
    createStateEvent(data: StateEventEntry): Promise<StateEventRecord>;
};
