import type { UpdateNameSpaceDTO } from "../auth/name-space/dto/update-name-space.dto";

/** Backend-neutral surface of the name-space service (foundation doc §4.1). */
export type INameSpaceService = {
    listAll(): Promise<any>;
    findByUser(userId: string): Promise<any>;
    create(nameSpace: any): Promise<any>;
    update(id: string, newNameSpace: UpdateNameSpaceDTO): Promise<any>;
    ensureTopicAndSubscribers(
        namespaceId: any,
        namespaceName: string,
        users: any[],
        isNameSpaceTopic: any
    ): Promise<any>;
    findOne(match: Record<string, any>): Promise<any>;
    getById(_id: string): Promise<any>;
};
