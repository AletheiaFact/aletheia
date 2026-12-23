import { isNameSpaceStaff } from "../../auth/viewer";
import type { BaseRequest } from "../../types";

/**
 * A review as the caller may see it. A hidden review keeps its content for
 * fact-checkers and above; for everyone else only the fact that it exists and
 * is hidden is left, which is what its page shows.
 */
export function toVisibleReview(review: any, req: BaseRequest): any {
    if (!review?.isHidden || isNameSpaceStaff(req, review.nameSpace)) {
        return review;
    }
    const { _id, data_hash, isHidden, isPublished, reportModel, date } = review;
    return { _id, data_hash, isHidden, isPublished, reportModel, date };
}

/**
 * Sentences and images carry the classification of their report. It goes with
 * the review: without one the caller may see, the content comes without it.
 */
export async function toVisibleContent(
    content: any,
    req: BaseRequest,
    getReview: () => Promise<any>
): Promise<any> {
    if (!content?.props?.classification) return content;
    const review = await getReview();
    if (review && toVisibleReview(review, req) === review) return content;

    const json = JSON.parse(JSON.stringify(content));
    delete json.props.classification;
    delete json.props.classificationMethodology;
    return json;
}
