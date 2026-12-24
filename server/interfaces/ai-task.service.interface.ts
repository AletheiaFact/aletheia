import type { CreateAiTaskDto } from "../ai-task/dto/create-ai-task.dto";
import type { AiTaskState } from "../ai-task/constants/ai-task.constants";
import type { UpdateAiTaskDto } from "../ai-task/dto/update-ai-task.dto";

/** Backend-neutral surface of the ai-task service (foundation doc §4.1). */
export type IAiTaskService = {
    create(createDto: CreateAiTaskDto): Promise<any>;
    findAll(state?: AiTaskState): Promise<any[]>;
    updateState(
        id: string,
        updateDto: UpdateAiTaskDto & { result?: any }
    ): Promise<any>;
};
