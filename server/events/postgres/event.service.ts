import { Injectable } from "@nestjs/common";
import type { IEventsService } from "../../interfaces/event.service.interface";
import { NotImplementedError } from "../../database/errors";

// Not ported yet: every method fails loudly with a 501 (foundation doc §1.5)
// so the application can boot on Postgres while the ports land.
@Injectable()
export class PostgresEventsService implements IEventsService {
    create(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "EventsService.create")
        );
    }

    update(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "EventsService.update")
        );
    }

    findAll(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "EventsService.findAll")
        );
    }

    findBySlug(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "EventsService.findBySlug")
        );
    }

    findByHash(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "EventsService.findByHash")
        );
    }

    getSlugByHash(..._args: any[]): Promise<any> {
        return Promise.reject(
            new NotImplementedError("postgres", "EventsService.getSlugByHash")
        );
    }
}
