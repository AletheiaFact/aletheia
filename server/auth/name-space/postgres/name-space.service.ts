import { Injectable } from "@nestjs/common";
import type { INameSpaceService } from "../../../interfaces/name-space.service.interface";
import { NotImplementedError } from "../../../database/errors";

// Not ported yet: every method fails loudly with a 501 (foundation doc §1.5)
// so the application can boot on Postgres while the ports land.
@Injectable()
export class PostgresNameSpaceService implements INameSpaceService {
    listAll(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "NameSpaceService.listAll")
        );
    }

    findByUser(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "NameSpaceService.findByUser")
        );
    }

    create(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "NameSpaceService.create")
        );
    }

    update(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "NameSpaceService.update")
        );
    }

    ensureTopicAndSubscribers(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError(
                "postgres",
                "NameSpaceService.ensureTopicAndSubscribers"
            )
        );
    }

    findOne(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "NameSpaceService.findOne")
        );
    }

    getById(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "NameSpaceService.getById")
        );
    }
}
