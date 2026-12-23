import { SessionOrM2MGuard } from "../../auth/m2m-or-session.guard";
import { SessionOrM2MGuardMock } from "../mocks/SessionOrM2MGuardMock";

/**
 * Gives every request of the app under test an admin session. The global
 * guard is registered with `useClass`, which `overrideGuard` does not reach,
 * so this replaces the guard's own check.
 */
export function signInAsAdmin(): void {
    SessionOrM2MGuard.prototype.canActivate = async (context) =>
        SessionOrM2MGuardMock.canActivate(context);
}
