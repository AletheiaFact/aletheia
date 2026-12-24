import type { ICopilotSessionService } from "../interfaces/copilot-session.service.interface";
import type { MongoCopilotSessionService } from "./mongo/copilot-session.service";
import type { PostgresCopilotSessionService } from "./postgres/copilot-session.service";
import type { ExactlyImplements } from "../interfaces/service-surface.type";

// Compile-time surface gate, enforced by yarn build-ts (see
// server/interfaces/service-surface.type.ts for the semantics).
export const _mongoExact: ExactlyImplements<
    MongoCopilotSessionService,
    ICopilotSessionService
> = true;
export const _pgExact: ExactlyImplements<
    PostgresCopilotSessionService,
    ICopilotSessionService
> = true;
