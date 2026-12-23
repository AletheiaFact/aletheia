import type { Machine } from "../dto/create-review-task.dto";
import type { ReviewTaskTypeEnum } from "../../types/enums";
import type { ISource } from "../../interfaces/source.interface";
import type {
    IImage,
    ISentence,
} from "../../interfaces/claim-content.interface";

export interface IListAllQuery {
    value: any;
    filterUser: { assigned: boolean; crossChecked: boolean; reviewed: boolean };
    nameSpace: string;
    reviewTaskType: ReviewTaskTypeEnum;
    page: number;
    pageSize: number;
    order: string | number;
    startDate?: string;
    endDate?: string;
}

export interface IPostProcess {
    data_hash: string;
    machine: Machine;
    target: any; // TODO: Type this properly as Claim | VerificationRequest
    reviewTaskType: ReviewTaskTypeEnum;
}

export interface IReviewTask {
    content: ISource | ISentence | IImage;
    usersName: string[];
    value: string;
    personalityName?: string;
    claimTitle?: string;
    targetId: string;
    personalityId?: string;
    contentModel?: string;
}
