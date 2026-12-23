import type { CreateEventDto, UpdateEventDto } from "../events/dto/event.dto";
import type { FilterEventsQueryDto } from "../events/dto/filter.dto";

/** Backend-neutral surface of the events service (foundation doc §4.1). */
export type IEventsService = {
    create(createEventDto: CreateEventDto): Promise<any>;
    update(id: string, updateEventDto: UpdateEventDto): Promise<any>;
    findAll(queryDto: FilterEventsQueryDto): Promise<any>;
    findBySlug(slug: string): Promise<any>;
    findByHash(data_hash: string): Promise<any>;
    getSlugByHash(data_hash: string): Promise<any>;
};
