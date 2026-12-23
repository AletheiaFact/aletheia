import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { EditorController } from "./editor.controler";
import { Editor, EditorSchema } from "./mongo/schemas/editor.schema";
import { editorServiceProvider } from "./editor.provider";
import { MongoEditorService } from "./mongo/editor.service";
import { PostgresEditorService } from "./postgres/editor.service";
import dbConfig from "../config/db.config";

const EditorModel = MongooseModule.forFeature([
    {
        name: Editor.name,
        schema: EditorSchema,
    },
]);

@Module({
    imports: [...(dbConfig.type === "mongodb" ? [EditorModel] : [])],
    providers: [
        editorServiceProvider,
        dbConfig.type === "postgres"
            ? PostgresEditorService
            : MongoEditorService,
    ],
    exports: ["EditorService"],
    controllers: [EditorController],
})
export class EditorModule {}
