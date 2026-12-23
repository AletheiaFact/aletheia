import {
    Inject,
    Injectable,
    Logger,
    Scope,
    UnauthorizedException,
} from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Status } from "../../auth/ability/ability.factory";
import { Model, Aggregate, Types, isValidObjectId } from "mongoose";

import OryService from "../../auth/ory/ory.service";
import { User, UserDocument } from "./schemas/user.schema";
import { Badge } from "../../badge/mongo/schemas/badge.schema";
import { NotificationService } from "../../notifications/notifications.service";
import { NameSpaceEnum } from "../../auth/name-space/mongo/schemas/name-space.schema";
import type { BaseRequest } from "../../types";
import { REQUEST } from "@nestjs/core";
import { GetUsersDTO } from "../dto/get-users.dto";
import { escapeRegex } from "../../util/regex.util";
import type { IReviewTaskStageHistoryService } from "../../interfaces/review-task-stage-history.service.interface";
import type { IHistoryService } from "../../interfaces/history.service.interface";
import type { IUsersService } from "../../interfaces/users.service.interface";

@Injectable({ scope: Scope.REQUEST })
export class MongoUsersService implements IUsersService {
    private readonly logger = new Logger("UserService");
    constructor(
        @Inject(REQUEST) private req: BaseRequest,
        @InjectModel(User.name) private UserModel: Model<UserDocument>,
        private oryService: OryService,
        private notificationService: NotificationService,
        @Inject("HistoryService") private historyService: IHistoryService,
        @Inject("ReviewTaskStageHistoryService")
        private stageHistory: IReviewTaskStageHistoryService
    ) {}

    async findAll(userQuery: GetUsersDTO): Promise<UserDocument[]> {
        const {
            searchName,
            filterOutRoles,
            badges,
            project,
            nameSpaceSlug = NameSpaceEnum.Main,
            canAssignUsers = true,
        } = userQuery;

        if (!this.req.user) {
            const safeSearchName = String(searchName || "")
                .replace(/[\n\r]/g, "")
                .slice(0, 100);
            this.logger.warn(
                `Unauthenticated user search attempt (searchName=${safeSearchName}, canAssignUsers=${canAssignUsers})`
            );
            throw new UnauthorizedException(
                "Authentication required to search users"
            );
        }

        const { _id: userId } = this.req.user;
        const pipeline: Aggregate<any[]> = this.UserModel.aggregate();

        const matchCondition = canAssignUsers
            ? {
                  name: {
                      $regex: escapeRegex(searchName || ""),
                      $options: "i",
                  },
                  [`role.${nameSpaceSlug}`]: {
                      $nin: [...(filterOutRoles || []), null],
                  },
                  ...(badges ? { badges } : {}),
              }
            : {
                  _id: new Types.ObjectId(userId),
              };

        pipeline.match(matchCondition);

        pipeline.lookup({
            from: "badges",
            localField: "badges",
            foreignField: "_id",
            as: "badges",
        });

        if (nameSpaceSlug && nameSpaceSlug !== NameSpaceEnum.Main) {
            pipeline
                .lookup({
                    from: "namespaces",
                    localField: "_id",
                    foreignField: "users",
                    as: "namespaces",
                })
                .match({
                    "namespaces.slug": nameSpaceSlug,
                });
        }

        pipeline.project(project || { _id: 1, name: 1, role: 1, badges: 1 });

        return await pipeline.exec();
    }
    /**
     * Retrieves all users from the database.
     */
    async getAllUsers(): Promise<UserDocument[]> {
        try {
            this.logger.log("Fetching all users from the database.");
            const users = await this.UserModel.find().exec();
            this.logger.log(`Fetched ${users.length} users.`);
            return users;
        } catch (error) {
            this.logger.error("Error fetching users:", error);
            throw error;
        }
    }

    async register(user: any) {
        const newUser = new this.UserModel(user);
        this.notificationService.createSubscriber(newUser);
        let createdOryId: string | undefined;
        if (!newUser.oryId) {
            this.logger.log("No user id provided, creating a new ory identity");
            const oryUser = await this.oryService.createIdentity(
                newUser,
                user.password,
                {
                    role: user.role,
                }
            );
            newUser.oryId = oryUser.id;
            createdOryId = oryUser.id;
        } else {
            const existingUser = await this.getByOryId(newUser.oryId);
            if (existingUser) {
                // Saving would hit the unique oryId index; bail out before
                // pointing the identity's user_id at a document never saved.
                throw new Error(
                    `A user is already linked to ory identity ${newUser.oryId}`
                );
            }
            this.logger.log("User id provided, updating an ory identity");
            await this.oryService.updateIdentity(newUser, user.password, {
                role: user.role,
            });
        }
        try {
            return await newUser.save();
        } catch (error) {
            // Don't leave an identity whose user_id points at no document.
            if (createdOryId) {
                await this.oryService
                    .deleteIdentity(createdOryId)
                    .catch((e) =>
                        this.logger.error(
                            `Failed to remove orphan ory identity ${createdOryId}`,
                            e
                        )
                    );
            }
            throw error;
        }
    }

    async getById(userId: string | Types.ObjectId) {
        const user = await this.UserModel.findById(
            typeof userId === "string" && isValidObjectId(userId)
                ? new Types.ObjectId(userId)
                : userId
        ).populate("badges");
        if (!user) {
            throw new Error(`User not found: ${userId}`);
        }
        this.logger.log(`Found user ${user._id}`);
        return user;
    }

    async getByEmail(email: string) {
        const user = await this.UserModel.findOne({ email });
        return user;
    }

    async getByOryId(oryId: string) {
        return this.UserModel.findOne({ oryId }, "email name oryId role");
    }

    async registerPasswordChange(userId: string | Types.ObjectId) {
        const user = await this.getById(userId);
        if (user.firstPasswordChanged === false) {
            user.firstPasswordChanged = true;
            this.logger.log(`User ${user._id} changed first password`);
            user.save();
        }
    }

    /**
     * Permanently deletes a user's account (LGPD/GDPR erasure). Removes every
     * copy of the user's PII: de-identifies their audit-trail entries (and the
     * copy of them on review tasks, `stateHistory`), deletes
     * the external Novu subscriber, deletes the Ory identity, and finally
     * hard-deletes the Mongo user document. External steps are best-effort so a
     * processor outage does not leave a half-deleted, unreachable account — the
     * Mongo user is deleted last, making the operation safely retryable.
     */
    async deleteAccount(userId: string | Types.ObjectId) {
        const user = await this.getById(userId);
        const id = user._id.toString();

        await this.historyService.scrubUserReferences(id);
        await this.stageHistory.scrubUser(id);

        try {
            await this.notificationService.deleteSubscriber(id);
        } catch (e) {
            this.logger.error(`Failed to delete Novu subscriber ${id}`, e);
        }

        try {
            if (user.oryId) {
                await this.oryService.deleteIdentity(user.oryId);
            }
        } catch (e) {
            this.logger.error(
                `Failed to delete Ory identity for user ${id}`,
                e
            );
        }

        await this.UserModel.findByIdAndDelete(id);
        this.logger.log(`Deleted account ${id}`);
    }

    async updateUser(
        userId: string | Types.ObjectId,
        updates: { role?: object; badges?: Badge[]; state?: Status }
    ) {
        const user = await this.getById(userId);

        if (updates.state) {
            await this.oryService.updateUserState(
                user,
                updates.state,
                updates.role as any
            );
        } else if (updates.role) {
            await this.oryService.updateUserRole(user, updates.role as any);
        }

        const safeUpdate: Record<string, any> = {};
        if (updates.role !== undefined) safeUpdate.role = updates.role;
        if (updates.badges !== undefined) safeUpdate.badges = updates.badges;
        if (updates.state !== undefined) safeUpdate.state = updates.state;

        const updatedUser = this.UserModel.findByIdAndUpdate(
            userId,
            { $set: safeUpdate },
            { new: true }
        );

        this.logger.log(`Updated user ${(userId as any)._id}`);
        return updatedUser;
    }
}
