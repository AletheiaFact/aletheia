/**
 * A review task as visitors without a session get it: how far the review is
 * and which form and labels it uses. Its texts, comments and people follow
 * with a session; the published review has its own route.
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
