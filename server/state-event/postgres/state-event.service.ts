import { Injectable } from "@nestjs/common";
import type { IStateEventService } from "../../interfaces/state-event.service.interface";
import { NotImplementedError } from "../../database/errors";

// Not ported yet: every method fails loudly with a 501 (foundation doc §1.5)
// so the application can boot on Postgres while the ports land.
@Injectable()
export class PostgresStateEventService implements IStateEventService {
    getStateEventParams(..._args: any[]): any {
        throw new NotImplementedError(
            "postgres",
            "StateEventService.getStateEventParams"
        );
    }

    createStateEvent(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "StateEventService.createStateEvent"
            )
        );
    }
}
