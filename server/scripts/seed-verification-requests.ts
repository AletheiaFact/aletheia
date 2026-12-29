import type { ITopicService } from "../interfaces/topic.service.interface";
import type { IVerificationRequestService } from "../interfaces/verification-request.service.interface";
import { computeDataHash } from "../verification-request/shared/verification-request.rules";
import { requests } from "./seed-data/verification-requests.json";

interface SeedVerificationRequestsDeps {
    verificationRequestService: IVerificationRequestService;
    topicService: ITopicService;
    log: (message: string) => void;
}

/**
 * Seeds verification requests in every board column. Uses the service instead
 * of the state machine, which would call the AI triage.
 */
export async function seedVerificationRequests(
    deps: SeedVerificationRequestsDeps
) {
    const { verificationRequestService, topicService, log } = deps;
    let created = 0;
    for (const { topics, source, ...request } of requests) {
        const existing = await verificationRequestService.findByDataHash(
            computeDataHash(request.content)
        );
        if (existing) continue;

        const topicIds: unknown[] = [];
        for (const name of topics) {
            const topic: any = await topicService.findOrCreateTopic({ name });
            topicIds.push(topic._id);
        }
        await verificationRequestService.create({
            ...request,
            date: new Date(request.date),
            topics: topicIds,
            source: [{ href: source }],
        } as any);
        created++;
    }
    log(`${created} verification requests created`);
}
