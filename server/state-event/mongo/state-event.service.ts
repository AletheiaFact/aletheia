import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { StateEvent, StateEventDocument } from "./schemas/state-event.schema";
import type { IStateEventService } from "../../interfaces/state-event.service.interface";

@Injectable()
export class MongoStateEventService implements IStateEventService {
    constructor(
        @InjectModel(StateEvent.name)
        private StateEventModel: Model<StateEventDocument>
    ) {}

    getStateEventParams(
        claimId: string,
        type: string,
        draft = false,
        taskId: string | null = null
    ) {
        const date = new Date();
        return {
            claimId,
            type,
            taskId,
            draft,
            date,
        };
    }

    async createStateEvent(data: Partial<StateEvent>) {
        const newStateEvent = new this.StateEventModel(data);
        return newStateEvent.save();
    }
}
