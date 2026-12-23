import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { History, HistorySchema } from "./mongo/schemas/history.schema";
import { ConfigModule } from "@nestjs/config";
import { HistoryController } from "./history.controller";
import { historyServiceProvider } from "./history.provider";
import { MongoHistoryService } from "./mongo/history.service";
import { PostgresHistoryService } from "./postgres/history.service";
import dbConfig from "../config/db.config";

const HistoryModel = MongooseModule.forFeature([
    {
        name: History.name,
        schema: HistorySchema,
    },
]);

@Module({
    imports: [
        ...(dbConfig.type === "mongodb" ? [HistoryModel] : []),
        ConfigModule,
    ],
    exports: ["HistoryService"],
    providers: [
        historyServiceProvider,
        dbConfig.type === "postgres"
            ? PostgresHistoryService
            : MongoHistoryService,
    ],
    controllers: [HistoryController],
})
export class HistoryModule {}
