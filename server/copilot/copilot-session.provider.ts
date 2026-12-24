import { Provider } from "@nestjs/common";
import type { ICopilotSessionService } from "../interfaces/copilot-session.service.interface";
import { MongoCopilotSessionService } from "./mongo/copilot-session.service";
import { PostgresCopilotSessionService } from "./postgres/copilot-session.service";
import { createDbServiceProvider } from "../database/db-service.provider";

export const copilotSessionServiceProvider: Provider =
    createDbServiceProvider<ICopilotSessionService>(
        "CopilotSessionService",
        MongoCopilotSessionService,
        PostgresCopilotSessionService
    );
