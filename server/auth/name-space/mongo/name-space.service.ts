import { Injectable, BadRequestException } from "@nestjs/common";
import { Model, Types, isValidObjectId } from "mongoose";
import { NameSpaceDocument, NameSpace } from "./schemas/name-space.schema";
import { InjectModel } from "@nestjs/mongoose";
import { UpdateNameSpaceDTO } from "../dto/update-name-space.dto";
import { NotificationService } from "../../../notifications/notifications.service";
import type { INameSpaceService } from "../../../interfaces/name-space.service.interface";

@Injectable()
export class MongoNameSpaceService implements INameSpaceService {
    constructor(
        @InjectModel(NameSpace.name)
        private NameSpaceModel: Model<NameSpaceDocument>,
        private notificationService: NotificationService
    ) {}

    listAll() {
        return this.NameSpaceModel.find().populate("users").exec();
    }

    findByUser(userId: string) {
        this.validateObjectId(userId, "User ID");
        return this.NameSpaceModel.find({ users: { $eq: userId } }).exec();
    }

    async create(nameSpace: any) {
        const newNameSpace = await new this.NameSpaceModel(nameSpace).save();

        await this.notificationService.createTopic(
            newNameSpace._id,
            newNameSpace.name
        );
        if (newNameSpace.users.length > 0) {
            await this.notificationService.addTopicSubscriber(
                newNameSpace._id,
                newNameSpace.users as any
            );
        }
        return newNameSpace;
    }

    async update(
        id: string,
        newNameSpace: UpdateNameSpaceDTO
    ): Promise<NameSpaceDocument | null> {
        const isNameSpaceTopic = await this.notificationService.getTopic(
            newNameSpace._id
        );

        await this.ensureTopicAndSubscribers(
            id,
            newNameSpace.name ?? "",
            newNameSpace.users ?? [],
            isNameSpaceTopic
        );

        const { _id, name, users, ...safeFields } = newNameSpace;
        return await this.NameSpaceModel.findByIdAndUpdate(
            new Types.ObjectId(_id),
            { $set: { ...safeFields, name, users } }
        );
    }

    async ensureTopicAndSubscribers(
        namespaceId: any,
        namespaceName: string,
        users: any[],
        isNameSpaceTopic: any
    ) {
        if (!isNameSpaceTopic) {
            await this.notificationService.createTopic(
                namespaceId,
                namespaceName
            );
        }
        await this.notificationService.addTopicSubscriber(namespaceId, users);
    }

    findOne(match: Record<string, any>): Promise<NameSpaceDocument | null> {
        return this.NameSpaceModel.findOne(match).exec();
    }

    getById(_id: string) {
        this.validateObjectId(_id, "ID");
        return this.NameSpaceModel.findById(_id).exec();
    }

    private validateObjectId(id: string, fieldName: string): void {
        if (!id || typeof id !== "string") {
            throw new BadRequestException(
                `${fieldName} must be a non-empty string`
            );
        }

        if (!isValidObjectId(id)) {
            throw new BadRequestException(
                `Invalid ${fieldName.toLowerCase()} format`
            );
        }
    }
}
