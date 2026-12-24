import { Injectable } from "@nestjs/common";
import type { IAiTaskService } from "../../interfaces/ai-task.service.interface";
import { NotImplementedError } from "../../database/errors";

// Not ported yet: every method fails loudly with a 501 (foundation doc §1.5)
// so the application can boot on Postgres while the ports land.
@Injectable()
export class PostgresAiTaskService implements IAiTaskService {
    create(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "AiTaskService.create")
        );
    }

    findAll(..._args: any[]): Promise<any[]> {
        return Promise.reject(
            new NotImplementedError("postgres", "AiTaskService.findAll")
        );
    }

    updateState(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "AiTaskService.updateState")
        );
    }
}
