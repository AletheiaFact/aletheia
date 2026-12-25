/**
 * Life of a student check. Three different accounts are always involved
 * (writer, colleague, instructor) and nothing here publishes: `approved`
 * only means the class may use the check in its community activity.
 */
export type CheckState =
    | "draft"
    | "cross-checking"
    | "instructor-review"
    | "returned"
    | "approved";

export type CheckEvent =
    | { type: "SUBMIT" }
    | { type: "CROSS_CHECK_AGREE" }
    | { type: "CROSS_CHECK_DISAGREE" }
    | { type: "APPROVE" }
    | { type: "RETURN" };

export interface CheckPeople {
    writerId: string;
    crossCheckerId?: string | null;
    instructorId: string;
}

export class CheckTransitionError extends Error {
    constructor(message: string, public readonly reason: "state" | "person") {
        super(message);
        this.name = "CheckTransitionError";
    }
}

type Actor = "writer" | "crossChecker" | "instructor";

const TRANSITIONS: Record<
    CheckEvent["type"],
    { from: CheckState[]; to: CheckState; actor: Actor }
> = {
    SUBMIT: {
        from: ["draft", "returned"],
        to: "cross-checking",
        actor: "writer",
    },
    CROSS_CHECK_AGREE: {
        from: ["cross-checking"],
        to: "instructor-review",
        actor: "crossChecker",
    },
    CROSS_CHECK_DISAGREE: {
        from: ["cross-checking"],
        to: "returned",
        actor: "crossChecker",
    },
    APPROVE: {
        from: ["instructor-review"],
        to: "approved",
        actor: "instructor",
    },
    RETURN: {
        from: ["instructor-review"],
        to: "returned",
        actor: "instructor",
    },
};

export function transitionCheck(
    state: CheckState,
    event: CheckEvent["type"],
    actorId: string,
    people: CheckPeople
): CheckState {
    const transition = TRANSITIONS[event];
    if (!transition.from.includes(state)) {
        throw new CheckTransitionError(
            `${event} is not possible from ${state}`,
            "state"
        );
    }
    const { writerId, crossCheckerId, instructorId } = people;
    if (
        writerId === instructorId ||
        writerId === crossCheckerId ||
        crossCheckerId === instructorId
    ) {
        throw new CheckTransitionError(
            "Writer, cross-checker and instructor must be different people",
            "person"
        );
    }
    const expected = {
        writer: writerId,
        crossChecker: crossCheckerId,
        instructor: instructorId,
    }[transition.actor];
    if (!expected || expected !== actorId) {
        throw new CheckTransitionError(
            `Only the ${transition.actor} can ${event}`,
            "person"
        );
    }
    return transition.to;
}
