import { Roles } from "./ability/ability.factory";
import { NameSpaceEnum } from "./name-space/schemas/name-space.schema";

type RequestLike = {
    user?: { _id?: unknown; role?: Record<string, any> };
    params?: Record<string, any>;
};

const ADMIN_ROLES: unknown[] = [Roles.Admin, Roles.SuperAdmin];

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
