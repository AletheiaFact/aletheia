import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Editor, EditorDocument } from "./schemas/editor.schema";
import { Model, Types } from "mongoose";
import type { IEditorService } from "../../interfaces/editor.service.interface";

@Injectable()
export class MongoEditorService implements IEditorService {
    constructor(
        @InjectModel(Editor.name)
        private EditorModel: Model<EditorDocument>
    ) {}

    async create(reference: string) {
        return this.EditorModel.create({ reference });
    }

    async getByReference(reference: string) {
        return this.EditorModel.findOne({ reference });
    }

    async updateByReference(reference: string, editorContentObject: any) {
        const editor = await this.EditorModel.findOneAndUpdate(
            { reference: new Types.ObjectId(reference) },
            { $set: { editorContentObject } },
            { new: true }
        );
        return editor;
    }
}
