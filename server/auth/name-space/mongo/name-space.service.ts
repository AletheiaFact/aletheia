import { Injectable } from "@nestjs/common";
import { Model, Types, isValidObjectId } from "mongoose";
import { NameSpaceDocument, NameSpace } from "./schemas/name-space.schema";
import { InjectModel } from "@nestjs/mongoose";
import { UpdateNameSpaceDTO } from "../dto/update-name-space.dto";
import { NotificationService } from "../../../notifications/notifications.service";
import type { INameSpaceService } from "../../../interfaces/name-space.service.interface";
import {
    assertNameSpaceId,
    createNameSpaceTopic,
    ensureTopicAndSubscribers,
} from "../shared/name-space.rules";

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
        assertNameSpaceId(userId, "User ID", isValidObjectId);
        return this.NameSpaceModel.find({ users: { $eq: userId } }).exec();
    }

    async create(nameSpace: any) {
        const newNameSpace = await new this.NameSpaceModel(nameSpace).save();

        await createNameSpaceTopic(this.notificationService, newNameSpace);
        return newNameSpace;
    }

    async update(
        id: string,
        newNameSpace: UpdateNameSpaceDTO
    ): Promise<NameSpaceDocument | null> {
        await ensureTopicAndSubscribers(
            this.notificationService,
            id,
            newNameSpace
        );

        const { _id, name, users, ...safeFields } = newNameSpace;
        return await this.NameSpaceModel.findByIdAndUpdate(
            new Types.ObjectId(_id),
            { $set: { ...safeFields, name, users } }
        );
    }

    findOne(match: Record<string, any>): Promise<NameSpaceDocument | null> {
        return this.NameSpaceModel.findOne(match).exec();
    }

    getById(_id: string) {
        assertNameSpaceId(_id, "ID", isValidObjectId);
        return this.NameSpaceModel.findById(_id).exec();
    }
}
