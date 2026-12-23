import {
    Inject,
    Injectable,
    InternalServerErrorException,
    Logger,
    NotFoundException,
} from "@nestjs/common";
import {
    HistoryType,
    TargetModel,
} from "../history/mongo/schemas/history.schema";
import { TrackingResponseDTO } from "./types/tracking.interfaces";
import type { IVerificationRequestService } from "../interfaces/verification-request.service.interface";
import { toError } from "../util/error-handling";
import type { IHistoryService } from "../interfaces/history.service.interface";

@Injectable()
export class TrackingService {
    private readonly logger = new Logger(TrackingService.name);

    constructor(
        @Inject("HistoryService")
        private readonly historyService: IHistoryService,
        @Inject("VerificationRequestService")
        private verificationRequestService: IVerificationRequestService
    ) {}

    /**
     * Returns the history of status changes (tracking) for a specific verification request.
     * Searches for "create" and "update" type histories and extracts only status transitions.
     * @param verificationRequestId The id of the verification request.
     * @returns Array of objects { id: string, status: string, date: Date }.
     */
    async getTrackingStatus(
        verificationRequestId: string
    ): Promise<TrackingResponseDTO> {
        try {
            // We only need to call verification requests here because we don't have histories for all verification request steps yet, so it's safer to use the latestStatus from the verification request instead of the history.
            const verificationRequest =
                await this.verificationRequestService.getById(
                    verificationRequestId
                );

            const { history } = await this.historyService.getHistoryForTarget(
                verificationRequestId,
                TargetModel.VerificationRequest,
                {
                    page: 0,
                    pageSize: 50,
                    order: "asc",
                    type: [HistoryType.Create, HistoryType.Update],
                }
            );

            if (!history || history.length === 0) {
                throw new NotFoundException(
                    `Verification request history for ID "${verificationRequestId}" not found.`
                );
            }

            const tracking = history
                .filter(
                    (history: any) =>
                        history.details?.after?.status &&
                        history.details?.before?.status !==
                            history.details?.after?.status
                )
                .map((history: any) => ({
                    id: history._id,
                    status: history.details?.after?.status,
                    date: new Date(history.date as string | Date),
                }));

            const latestStatus = verificationRequest?.status ?? "unknown";

            return {
                currentStatus: latestStatus,
                historyEvents: tracking,
            };
        } catch (error) {
            if (error instanceof NotFoundException) {
                this.logger.warn(
                    `Tracking not found for ID: ${verificationRequestId}`
                );
                throw error;
            }
            const err = toError(error);
            this.logger.error(
                `Failed to fetch tracking for ID: ${verificationRequestId}`,
                err.stack
            );
            throw new InternalServerErrorException(
                "Internal server error while fetching tracking status."
            );
        }
    }
}
