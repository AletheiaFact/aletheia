import {
    Controller,
    Post,
    Get,
    Patch,
    Param,
    Query,
    Body,
    Inject,
} from "@nestjs/common";
import { ApiTags, ApiOperation } from "@nestjs/swagger";
import type { CreateAiTaskDto } from "./dto/create-ai-task.dto";
import type { UpdateAiTaskDto } from "./dto/update-ai-task.dto";
import { AiTask } from "./mongo/schemas/ai-task.schema";
import { AiTaskState } from "./constants/ai-task.constants";
import { ObjectIdValidationPipe } from "./pipes/objectid-validation.pipe";
import { AdminOnly } from "../auth/decorators/auth.decorator";
import type { IAiTaskService } from "../interfaces/ai-task.service.interface";

@ApiTags("ai-tasks")
@Controller("api/ai-tasks")
export class AiTaskController {
    constructor(
        @Inject("AiTaskService") private readonly aiTaskService: IAiTaskService
    ) {}

    @AdminOnly({ allowM2M: true })
    @ApiOperation({ summary: "Enqueue a new AI task" })
    @Post()
    create(@Body() createDto: CreateAiTaskDto) {
        return this.aiTaskService.create(createDto);
    }

    @AdminOnly({ allowM2M: true })
    @ApiOperation({ summary: "Get all pending AI tasks" })
    @Get("pending")
    getPending() {
        return this.aiTaskService.findAll(AiTaskState.PENDING);
    }

    @AdminOnly({ allowM2M: true })
    @ApiOperation({ summary: "Get AI tasks by state" })
    @Get()
    findAll(@Query("state") state?: string) {
        const typedState = state as AiTask["state"];
        return this.aiTaskService.findAll(typedState);
    }

    @AdminOnly({ allowM2M: true })
    @ApiOperation({
        summary: "Update AI task state and optionally dispatch result",
    })
    @Patch(":id")
    update(
        @Param("id", ObjectIdValidationPipe) id: string,
        @Body() updateDto: UpdateAiTaskDto & { result?: any }
    ) {
        return this.aiTaskService.updateState(id, updateDto);
    }
}
