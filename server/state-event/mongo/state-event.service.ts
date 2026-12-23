import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { StateEvent, StateEventDocument } from "./schemas/state-event.schema";
import type {
    IStateEventService,
    StateEventEntry,
} from "../../interfaces/state-event.service.interface";
import { buildStateEvent } from "../shared/state-event.rules";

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
        return buildStateEvent(claimId, type, draft, taskId);
    }

    async createStateEvent(data: StateEventEntry | Partial<StateEvent>) {
        const newStateEvent = new this.StateEventModel(data);
        return newStateEvent.save();
    }
}
