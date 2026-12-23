import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { HistoryModule } from "../../../history/history.module";
import { EditorModule } from "../../../editor/editor.module";
import { Debate, DebateSchema } from "./mongo/schemas/debate.schema";
import { Speech, SpeechSchema } from "../speech/mongo/schemas/speech.schema";
import {
    Paragraph,
    ParagraphSchema,
} from "../paragraph/mongo/schemas/paragraph.schema";
import {
    Sentence,
    SentenceSchema,
} from "../sentence/mongo/schemas/sentence.schema";
import { debateServiceProvider } from "./debate.provider";
import { MongoDebateService } from "./mongo/debate.service";
import { PostgresDebateService } from "./postgres/debate.service";
import dbConfig from "../../../config/db.config";

// Speech, Paragraph and Sentence are registered here so the debate can
// read draft transcript speeches and publish them on approval.
const DebateModel = MongooseModule.forFeature([
    {
        name: Debate.name,
        schema: DebateSchema,
    },
    { name: Speech.name, schema: SpeechSchema },
    { name: Paragraph.name, schema: ParagraphSchema },
    { name: Sentence.name, schema: SentenceSchema },
]);

@Module({
    imports: [
        ...(dbConfig.type === "mongodb" ? [DebateModel] : []),
        EditorModule,
        HistoryModule,
    ],
    providers: [
        debateServiceProvider,
        dbConfig.type === "postgres"
            ? PostgresDebateService
            : MongoDebateService,
    ],
    exports: ["DebateService"],
})
export class DebateModule {}
