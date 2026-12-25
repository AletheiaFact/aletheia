import type { StateEventEntry } from "../../interfaces/state-event.service.interface";

/** The event a state change writes (pure: shared by both backends). */
export function buildStateEvent(
    claimId: string,
    type: string,
    draft = false,
    taskId: string | null = null
): StateEventEntry {
    return { claimId, type, taskId, draft, date: new Date() };
}
