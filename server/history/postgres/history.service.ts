import { Injectable } from "@nestjs/common";
import type { IHistoryService } from "../../interfaces/history.service.interface";
import { NotImplementedError } from "../../database/errors";

// Not ported yet: every method fails loudly with a 501 (foundation doc §1.5)
// so the application can boot on Postgres while the ports land.
@Injectable()
export class PostgresHistoryService implements IHistoryService {
    getHistoryParams(..._args: any[]): any {
        throw new NotImplementedError(
            "postgres",
            "HistoryService.getHistoryParams"
        );
    }

    createHistory(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "HistoryService.createHistory")
        );
    }

    getHistoryForTarget(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "HistoryService.getHistoryForTarget"
            )
        );
    }

    scrubUserReferences(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "HistoryService.scrubUserReferences"
            )
        );
    }

    getDescriptionForHide(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "HistoryService.getDescriptionForHide"
            )
        );
    }
}
