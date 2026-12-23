import type { EntityRef } from "./entity-ref.type";
import type { GetUsersDTO } from "../users/dto/get-users.dto";
import type { Badge } from "../badge/mongo/schemas/badge.schema";
import type { Status } from "../auth/ability/ability.factory";

/** Backend-neutral surface of the users service (foundation doc §4.1). */
export type IUsersService = {
    findAll(userQuery: GetUsersDTO): Promise<any[]>;
    getAllUsers(): Promise<any[]>;
    register(user: any): Promise<any>;
    getById(userId: EntityRef): Promise<any>;
    getByEmail(email: string): Promise<any>;
    getByOryId(oryId: string): Promise<any>;
    registerPasswordChange(userId: EntityRef): Promise<any>;
    deleteAccount(userId: EntityRef): Promise<any>;
    updateUser(
        userId: EntityRef,
        updates: { role?: object; badges?: Badge[]; state?: Status }
    ): Promise<any>;
};
