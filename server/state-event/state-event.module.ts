import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { ConfigModule } from "@nestjs/config";
import {
    StateEvent,
    StateEventSchema,
} from "./mongo/schemas/state-event.schema";
import { stateEventServiceProvider } from "./state-event.provider";
import { MongoStateEventService } from "./mongo/state-event.service";
import { PostgresStateEventService } from "./postgres/state-event.service";
import dbConfig from "../config/db.config";

const StateEventModel = MongooseModule.forFeature([
    {
        name: StateEvent.name,
        schema: StateEventSchema,
    },
]);

@Module({
    imports: [
        ...(dbConfig.type === "mongodb" ? [StateEventModel] : []),
        ConfigModule,
    ],
    exports: ["StateEventService"],
    providers: [
        stateEventServiceProvider,
        dbConfig.type === "postgres"
            ? PostgresStateEventService
            : MongoStateEventService,
    ],
})
export class StateEventModule {}
