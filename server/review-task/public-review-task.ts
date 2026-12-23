import { isNameSpaceStaff, isSelf } from "../auth/viewer";
import { NameSpaceEnum } from "../auth/name-space/schemas/name-space.schema";

type RequestLike = Parameters<typeof isSelf>[0];

/**
 * Work on a task is for fact-checkers and above in its name space, and for
 * the people the task is assigned to whatever their role is now.
 */
export function mayWorkOnTask(
    req: RequestLike,
    task: { nameSpace?: string; machine?: any }
): boolean {
    const reviewData = task.machine?.context?.reviewData;
    return (
        isNameSpaceStaff(req, task.nameSpace || NameSpaceEnum.Main) ||
        [
            ...(reviewData?.usersId ?? []),
            reviewData?.crossCheckerId,
            reviewData?.reviewerId,
        ].some((id) => isSelf(req, id))
    );
}

/** The whole task for the people who work on it, its public part for others. */
export function toVisibleReviewTask(reviewTask: any, req: RequestLike) {
    return reviewTask && mayWorkOnTask(req, reviewTask)
        ? reviewTask
        : toPublicReviewTask(reviewTask);
}

/**
 * A review task as people who do not work on it get it: how far the review is
 * and which form and labels it uses. The published review has its own route.
 */
export function toPublicReviewTask(reviewTask: any) {
    if (!reviewTask) return reviewTask;
    const { reportModel, classificationMethodology, machine } = reviewTask;
    return {
        reportModel,
        classificationMethodology,
        machine: {
            value: machine?.value,
            // The page's state machine starts from this context
            context: {
                isPublicView: true,
                reviewData: { usersId: [] },
                review: {},
            },
        },
    };
}
