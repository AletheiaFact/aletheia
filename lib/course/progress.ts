import { COURSE_HOURS, CURRICULUM } from "./curriculum";

/** Accepted evidence per activity id. */
export type Evidence = Record<string, number>;

export interface Progress {
    activities: {
        id: string;
        done: number;
        required: number;
        complete: boolean;
        hours: number;
    }[];
    hours: number;
    communityHours: number;
    totalHours: number;
    complete: boolean;
    /** First unfinished activity, so nobody ends a session without a next step. */
    nextActivityId: string | null;
}

export function computeProgress(evidence: Evidence): Progress {
    const activities = CURRICULUM.map((activity) => {
        const done = Math.min(
            Math.max(evidence[activity.id] ?? 0, 0),
            activity.required
        );
        const complete = done >= activity.required;
        return {
            id: activity.id,
            done,
            required: activity.required,
            complete,
            hours: complete ? activity.hours : 0,
        };
    });
    const sum = (filter: (index: number) => boolean) =>
        activities.reduce(
            (total, activity, index) =>
                filter(index) ? total + activity.hours : total,
            0
        );
    return {
        activities,
        hours: sum(() => true),
        communityHours: sum((index) => CURRICULUM[index].community),
        totalHours: COURSE_HOURS,
        complete: activities.every((activity) => activity.complete),
        nextActivityId:
            activities.find((activity) => !activity.complete)?.id ?? null,
    };
}
