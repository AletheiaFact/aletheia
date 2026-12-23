import { Body, Controller, Param, Put, Inject } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { IEditorService } from "../interfaces/editor.service.interface";

@Controller()
export class EditorController {
    constructor(
        @Inject("EditorService") private editorService: IEditorService
    ) {}

    @ApiTags("editor")
    @Put("api/editor/:reference")
    public async updateEditor(
        @Param("reference") reference: string,
        @Body() body: { editorContentObject: any }
    ) {
        const { editorContentObject } = body;
        return this.editorService.updateByReference(
            reference,
            editorContentObject
        );
    }
}
