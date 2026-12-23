import { Provider } from "@nestjs/common";
import type { IUsersService } from "../interfaces/users.service.interface";
import { MongoUsersService } from "./mongo/users.service";
import { PostgresUsersService } from "./postgres/users.service";
import { createDbServiceProvider } from "../database/db-service.provider";

export const usersServiceProvider: Provider =
    createDbServiceProvider<IUsersService>(
        "UsersService",
        MongoUsersService,
        PostgresUsersService
    );
