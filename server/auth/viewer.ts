import { Roles } from "./ability/ability.factory";
import { NameSpaceEnum } from "./name-space/schemas/name-space.schema";

type RequestLike = {
    user?: { _id?: unknown; role?: Record<string, any>; isM2M?: boolean };
    params?: Record<string, any>;
};

const ADMIN_ROLES: unknown[] = [Roles.Admin, Roles.SuperAdmin];
const STAFF_ROLES: unknown[] = [
    Roles.FactChecker,
    Roles.Reviewer,
    ...ADMIN_ROLES,
];

/** True when the caller is an admin of this name space. */
export function isNameSpaceAdmin(
    req: RequestLike,
    nameSpace: string = NameSpaceEnum.Main
): boolean {
    return ADMIN_ROLES.includes(req.user?.role?.[nameSpace]);
}

/** For content that belongs to no name space, such as personalities. */
export function administersAnyNameSpace(req: RequestLike): boolean {
    return Object.values(req.user?.role ?? {}).some((role) =>
        ADMIN_ROLES.includes(role)
    );
}

/**
 * True when the caller works on fact-checks in this name space: a
 * fact-checker or above, or a machine client with the integration role.
 */
export function isNameSpaceStaff(
    req: RequestLike,
    nameSpace: string = NameSpaceEnum.Main
): boolean {
    const role = req.user?.role?.[nameSpace];
    return (
        STAFF_ROLES.includes(role) ||
        (!!req.user?.isM2M && role === Roles.Integration)
    );
}

/** True when the request's session belongs to the user with this id. */
export function isSelf(req: RequestLike, userId: unknown): boolean {
    return (
        !!req.user?._id && !!userId && String(req.user._id) === String(userId)
    );
}

/**
 * True when the caller administers the account: a main admin does so for
 * every account, a name space admin for the accounts with a role there.
 */
export function administersUser(
    req: RequestLike,
    user: { role?: Record<string, any> | object }
): boolean {
    const callerRole = req.user?.role ?? {};
    if (ADMIN_ROLES.includes(callerRole[NameSpaceEnum.Main])) return true;

    const nameSpace = req.params?.namespace;
    return (
        !!nameSpace &&
        ADMIN_ROLES.includes(callerRole[nameSpace]) &&
        !!(user.role as Record<string, any> | undefined)?.[nameSpace]
    );
}
