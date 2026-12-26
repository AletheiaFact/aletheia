import { ConflictException } from "@nestjs/common";
import { NameSpaceEnum } from "../auth/name-space/schemas/name-space.schema";
import {
    CreateDebateClaimSchema,
    CreateImageClaimSchema,
    CreateUnattributedClaimSchema,
} from "../claim/dto/claim.dto";
import type { DebateService } from "../claim/types/debate/debate.service";
import type { IClaimService } from "../interfaces/claim.service.interface";
import { ContentModelEnum } from "../types/enums";
import { claims } from "./seed-data/claim-types.json";

const schemas: Record<string, any> = {
    [ContentModelEnum.Image]: CreateImageClaimSchema.omit({ recaptcha: true }),
    [ContentModelEnum.Debate]: CreateDebateClaimSchema.omit({
        recaptcha: true,
    }),
    [ContentModelEnum.Unattributed]: CreateUnattributedClaimSchema,
};

interface SeedClaimTypesDeps {
    claimService: IClaimService;
    debateService: DebateService;
    // Mongo ids by Wikidata id.
    personalityIds: Map<string, string>;
    log: (message: string) => void;
}

/** Seeds one image, one unattributed and one live debate claim. */
export async function seedClaimTypes(deps: SeedClaimTypesDeps) {
    const { claimService, debateService, personalityIds, log } = deps;
    let created = 0;
    for (const seedClaim of claims) {
        const parsed = schemas[seedClaim.contentModel].safeParse({
            ...seedClaim,
            nameSpace: NameSpaceEnum.Main,
            personalities: seedClaim.personalities.map((id) =>
                personalityIds.get(id)
            ),
        });
        if (!parsed.success) {
            log(`Claim skipped, invalid: "${seedClaim.title}"`);
            continue;
        }
        try {
            const claim: any = await claimService.create(parsed.data);
            created++;
            // The home page only lists live debates.
            if (seedClaim.contentModel === ContentModelEnum.Debate) {
                await debateService.updateDebateStatus(claim.contentId, true);
            }
        } catch (e) {
            if (!(e instanceof ConflictException)) throw e;
        }
    }
    log(`${created} image, debate and unattributed claims created`);
}
