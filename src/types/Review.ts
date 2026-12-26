export interface Review {
    id: string;
    personality: string;
    usersId: string[];
    isPartialReview: boolean;
    crossCheckerId: string;
    reviewerId: string
    /** Set on list items (GET /api/review), unique per review */
    reviewHref?: string;
}

export interface SourceProps {
    id?: string;
    field?: string | null;
    targetText?: string | null;
    textRange?: number[] | string | null;
};

export interface ReviewSource {
    id?: string;
    href?: string;
    props?: SourceProps;
    field?: string | null;
};

export type ReviewSourceInput = ReviewSource | string;
