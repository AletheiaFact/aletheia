import type {
    ICongressReadService,
    ICongressService,
} from "../interfaces/congress.service.interface";
import { createDbServiceProvider } from "../database/db-service.provider";
import { MongoCongressReadService } from "./mongo/congress-read.service";
import { MongoCongressService } from "./mongo/congress.service";
import {
    PostgresCongressReadService,
    PostgresCongressService,
} from "./postgres/congress.service";

export const congressServiceProvider =
    createDbServiceProvider<ICongressService>(
        "CongressService",
        MongoCongressService,
        PostgresCongressService
    );

export const congressReadServiceProvider =
    createDbServiceProvider<ICongressReadService>(
        "CongressReadService",
        MongoCongressReadService,
        PostgresCongressReadService
    );
