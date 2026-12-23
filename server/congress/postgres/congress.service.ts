import { Injectable } from "@nestjs/common";
import { NotImplementedError } from "../../database/errors";
import type {
    ICongressReadService,
    ICongressService,
} from "../../interfaces/congress.service.interface";

/**
 * The congress pipeline files into review tasks, which only exist on MongoDB,
 * so on Postgres it answers 501 until those are ported.
 */
const notPorted = (method: string) => async (): Promise<never> => {
    throw new NotImplementedError("postgres", `congress.${method}`);
};

@Injectable()
export class PostgresCongressService implements ICongressService {
    findMember = notPorted("findMember");
    saveMember = notPorted("saveMember");
    findPersonalityByWikidata = notPorted("findPersonalityByWikidata");
    findUnidentifiedPersonality = notPorted("findUnidentifiedPersonality");
    isActivePersonality = notPorted("isActivePersonality");
    findSpeech = notPorted("findSpeech");
    upsertSpeech = notPorted("upsertSpeech");
    reserveForClaim = notPorted("reserveForClaim");
    releaseReservation = notPorted("releaseReservation");
    setClaim = notPorted("setClaim");
    findFiledDraft = notPorted("findFiledDraft");
    recordFiledDraft = notPorted("recordFiledDraft");
}

@Injectable()
export class PostgresCongressReadService implements ICongressReadService {
    listMembers = notPorted("listMembers");
    getByPersonality = notPorted("getByPersonality");
    getStats = notPorted("getStats");
}
