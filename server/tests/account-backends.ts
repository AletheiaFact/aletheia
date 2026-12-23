import { randomUUID } from "crypto";
import { Types } from "mongoose";
import { vi } from "vitest";
import type { IBadgeService } from "../interfaces/badge.service.interface";
import type { INameSpaceService } from "../interfaces/name-space.service.interface";
import type { IUsersService } from "../interfaces/users.service.interface";
import { MongoUsersService } from "../users/mongo/users.service";
import { PostgresUsersService } from "../users/postgres/users.service";
import { appUser } from "../users/postgres/schema/user.schema";
import { MongoNameSpaceService } from "../auth/name-space/mongo/name-space.service";
import { PostgresNameSpaceService } from "../auth/name-space/postgres/name-space.service";
import { nameSpace } from "../auth/name-space/postgres/schema/name-space.schema";
import { MongoBadgeService } from "../badge/mongo/badge.service";
import { PostgresBadgeService } from "../badge/postgres/badge.service";
import { badge } from "../badge/postgres/schema/badge.schema";
import { image } from "../claim/types/image/postgres/schema/image.schema";
import {
    getTestAccountModels,
    missingMongoId,
    resetTestAccounts,
} from "./mongo-contract-setup";
import { getTestDrizzle, resetTestDrizzle } from "./postgres-setup";

/**
 * Users, namespaces and badges on both backends, for the contract specs of
 * the three modules. Outside services (Ory, Novu, history) are mocks.
 */

const externalServices = () => ({
    ory: {
        createIdentity: vi.fn().mockResolvedValue({ id: "new-ory-id" }),
        updateIdentity: vi.fn().mockResolvedValue({}),
        updateUserState: vi.fn().mockResolvedValue({}),
        updateUserRole: vi.fn().mockResolvedValue({}),
        deleteIdentity: vi.fn().mockResolvedValue({}),
    },
    novu: {
        createSubscriber: vi.fn().mockResolvedValue(undefined),
        deleteSubscriber: vi.fn().mockResolvedValue(undefined),
        getTopic: vi.fn().mockResolvedValue(undefined),
        createTopic: vi.fn().mockResolvedValue(undefined),
        addTopicSubscriber: vi.fn().mockResolvedValue(undefined),
    },
    history: { scrubUserReferences: vi.fn().mockResolvedValue(undefined) },
    stageHistory: {
        refresh: vi.fn().mockResolvedValue(undefined),
        scrubUser: vi.fn().mockResolvedValue(undefined),
    },
});

export type SeedUser = {
    name: string;
    email?: string;
    oryId?: string;
    role?: Record<string, string>;
    badges?: string[];
    firstPasswordChanged?: boolean;
};

export type AccountStack = {
    external: ReturnType<typeof externalServices>;
    users: (requestUser?: { _id: string } | null) => IUsersService;
    nameSpaces: INameSpaceService;
    badges: IBadgeService;
    seedUser: (user: SeedUser) => Promise<string>;
    seedImage: () => Promise<string>;
    seedBadge: (name: string, imageId: string) => Promise<string>;
    seedNameSpace: (slug: string, users: string[]) => Promise<string>;
};

const userDefaults = (user: SeedUser) => ({
    name: user.name,
    email: user.email ?? `${user.name.toLowerCase()}@example.org`,
    oryId: user.oryId ?? `ory-${user.name}`,
    role: user.role ?? { main: "regular" },
    firstPasswordChanged: user.firstPasswordChanged ?? false,
});

const imageFields = {
    content: "https://example.org/badge.png",
    props: { width: 1 },
};

async function postgresStack(): Promise<AccountStack> {
    await resetTestDrizzle();
    const db = await getTestDrizzle();
    const external = externalServices();
    // Distinct, increasing timestamps: reads are ordered by insertion time.
    let tick = Date.UTC(2026, 0, 1);
    const createdAt = () => new Date((tick += 1000));
    return {
        external,
        users: (user = { _id: randomUUID() }) =>
            new (PostgresUsersService as any)(
                { user } as any,
                db as any,
                external.ory as any,
                external.novu as any,
                external.history as any
            ),
        nameSpaces: new (PostgresNameSpaceService as any)(
            db as any,
            external.novu as any
        ),
        badges: new PostgresBadgeService(db as any),
        seedUser: async (user) => {
            const [row] = await db
                .insert(appUser)
                .values({
                    ...userDefaults(user),
                    badgeIds: user.badges,
                    createdAt: createdAt(),
                })
                .returning();
            return row.id;
        },
        seedImage: async () => {
            const [row] = await db
                .insert(image)
                .values({ ...imageFields, dataHash: "hash" })
                .returning();
            return row.id;
        },
        seedBadge: async (name, imageId) => {
            const [row] = await db
                .insert(badge)
                .values({
                    name,
                    description: `${name} badge`,
                    imageId,
                    createdAt: createdAt(),
                })
                .returning();
            return row.id;
        },
        seedNameSpace: async (slug, userIds) => {
            const [row] = await db
                .insert(nameSpace)
                .values({ name: slug, slug, userIds, createdAt: createdAt() })
                .returning();
            return row.id;
        },
    };
}

async function mongoStack(): Promise<AccountStack> {
    const models = await getTestAccountModels();
    await resetTestAccounts();
    const external = externalServices();
    const idOf = (doc: any) => String(doc._id);
    return {
        external,
        users: (user = { _id: missingMongoId() }) =>
            new MongoUsersService(
                { user } as any,
                models.user,
                external.ory as any,
                external.novu as any,
                external.history as any,
                external.stageHistory as any
            ),
        nameSpaces: new MongoNameSpaceService(
            models.nameSpace,
            external.novu as any
        ),
        badges: new MongoBadgeService(models.badge) as unknown as IBadgeService,
        seedUser: async (user) =>
            idOf(
                await models.user.create({
                    ...userDefaults(user),
                    badges: user.badges,
                } as any)
            ),
        seedImage: async () =>
            idOf(
                await models.image.create({
                    ...imageFields,
                    data_hash: "hash",
                } as any)
            ),
        seedBadge: async (name, imageId) =>
            idOf(
                await models.badge.create({
                    name,
                    description: `${name} badge`,
                    image: new Types.ObjectId(imageId),
                } as any)
            ),
        seedNameSpace: async (slug, users) =>
            idOf(
                await models.nameSpace.create({
                    name: slug,
                    slug,
                    users,
                } as any)
            ),
    };
}

export const accountBackends = [
    {
        name: "postgres",
        setup: postgresStack,
        makeMissingId: () => randomUUID() as string,
    },
    { name: "mongodb", setup: mongoStack, makeMissingId: missingMongoId },
];

export const idOf = (entity: any): string => String(entity?._id ?? entity);
