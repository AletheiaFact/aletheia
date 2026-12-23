import { Controller, Get, Logger, Param, Post, Inject } from "@nestjs/common";
import { ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { AdminOnly } from "../../auth/decorators/auth.decorator";
import { ZodBody } from "../../common/validation";
import {
    ClaimEditCommitRequestDto,
    ClaimEditCommitRequestSchema,
} from "./dto/claim-edit-commit-request.dto";
import type { IAdminEditorService } from "../../interfaces/admin-editor.service.interface";

@ApiTags("admin-claim-editor")
@Controller(":namespace?/api/claim/:id/admin-edit")
export class AdminEditorController {
    private readonly logger = new Logger(AdminEditorController.name);

    constructor(
        @Inject("AdminEditorService")
        private readonly service: IAdminEditorService
    ) {}

    @AdminOnly()
    @Get("view")
    @ApiOperation({
        summary: "Load editable view of a claim",
    })
    @ApiResponse({ status: 200, description: "Editable view" })
    @ApiResponse({ status: 403, description: "Not an admin" })
    @ApiResponse({ status: 404, description: "Claim not found" })
    view(@Param("id") id: string) {
        return this.service.view(id);
    }

    @AdminOnly()
    @Post("commit")
    @ApiOperation({
        summary: "Apply the edit and cascade updates atomically",
    })
    @ApiResponse({ status: 200, description: "Commit succeeded" })
    @ApiResponse({ status: 400, description: "Validation failure" })
    @ApiResponse({ status: 409, description: "Concurrency conflict" })
    commit(
        @Param("id") id: string,
        @ZodBody(ClaimEditCommitRequestSchema)
        payload: ClaimEditCommitRequestDto
    ) {
        return this.service.commit(id, payload);
    }
}
