import {
    BadRequestException,
    Inject,
    Injectable,
    InternalServerErrorException,
    Logger,
    NotFoundException,
    Scope,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { toError } from "../../../../util/error-handling";
import { Model, Types } from "mongoose";
import { Image, ImageDocument } from "./schemas/image.schema";
import {
    TargetModel,
    HistoryType,
} from "../../../../history/mongo/schemas/history.schema";
import { REQUEST } from "@nestjs/core";
import type { IReportService } from "../../../../interfaces/report.service.interface";
import type { BaseRequest } from "../../../../types";
import { GetByDataHashDto } from "../../../dto/get-by-datahash.dto";
import type { IImageService } from "../../../../interfaces/image.service.interface";
import { imageFromUpload } from "../../../shared/image.rules";
import { withReportClassification } from "../../../../report/shared/report.rules";
import type { IHistoryService } from "../../../../interfaces/history.service.interface";

@Injectable({ scope: Scope.REQUEST })
export class MongoImageService implements IImageService {
    private readonly logger = new Logger(MongoImageService.name);

    constructor(
        @Inject(REQUEST) private req: BaseRequest,
        @InjectModel(Image.name)
        private ImageModel: Model<ImageDocument>,
        @Inject("HistoryService") private historyService: IHistoryService,
        @Inject("ReportService") private reportService: IReportService
    ) {}

    async create(image: Record<string, any>, claimRevisionId: any = null) {
        const imageSchema = {
            ...imageFromUpload(image),
            claimRevisionId: claimRevisionId,
        };

        const newImage = await new this.ImageModel(imageSchema).save();

        const history = this.historyService.getHistoryParams(
            newImage._id,
            TargetModel.Image,
            this.req.user?._id,
            HistoryType.Create,
            newImage
        );
        await this.historyService.createHistory(history as any);
        return newImage;
    }

    getById(id: string): Promise<ImageDocument | null> {
        return this.ImageModel.findById(id).exec();
    }

    async getByDataHash(data_hash: string) {
        const validatedParams = GetByDataHashDto.safeParse({ data_hash });

        if (!validatedParams.success) {
            throw new BadRequestException("Invalid data_hash format");
        }

        const { data_hash: validatedHash } = validatedParams.data;

        const report = await this.reportService.findByDataHash(validatedHash);
        const image = await this.ImageModel.findOne({
            data_hash: validatedHash,
        });
        if (image) {
            image.props = withReportClassification(image.props, report);
            return image;
        } else {
            throw new NotFoundException();
        }
    }

    async updateImageWithTopics(
        topics: any[],
        data_hash: string
    ): Promise<ImageDocument | null> {
        if (!Array.isArray(topics)) {
            throw new BadRequestException("Invalid topics array.");
        }

        const image = await this.getByDataHash(data_hash);

        return this.ImageModel.findByIdAndUpdate(
            image._id,
            { $set: { topics } },
            { new: true }
        );
    }

    /**
     * Searches for image data hashes associated with a specific topic.
     * @param topicId - The topic identifier.
     * @returns Array of image data hashes.
     */
    async getHashesByTopic(topicId: string): Promise<string[]> {
        this.logger.debug(`Fetching image hashes for topic: ${topicId}`);
        try {
            const images = await this.ImageModel.find(
                { "topics.id": { $eq: new Types.ObjectId(topicId) } },
                { data_hash: 1 }
            ).lean();

            this.logger.debug(
                `Successfully retrieved ${images.length} image hashes for topic: ${topicId}`
            );

            return images.map((image) => image.data_hash);
        } catch (error) {
            const err = toError(error);
            this.logger.error(
                `Failed to fetch image hashes for topic: ${topicId}`,
                err.stack
            );
            throw new InternalServerErrorException(
                `An error occurred while retrieving images for the requested topic.`
            );
        }
    }
}
