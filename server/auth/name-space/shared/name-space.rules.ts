import { BadRequestException } from "@nestjs/common";
import type { NotificationService } from "../../../notifications/notifications.service";

/** Each backend passes its own id format check. */
export function assertNameSpaceId(
    id: unknown,
    fieldName: string,
    isValidId: (id: string) => boolean
): asserts id is string {
    if (!id || typeof id !== "string") {
        throw new BadRequestException(
            `${fieldName} must be a non-empty string`
        );
    }
    if (!isValidId(id)) {
        throw new BadRequestException(
            `Invalid ${fieldName.toLowerCase()} format`
        );
    }
}

/** A new namespace gets a Novu topic, with its users subscribed. */
export async function createNameSpaceTopic(
    notificationService: NotificationService,
    created: { _id: any; name: string; users: any[] }
): Promise<void> {
    await notificationService.createTopic(created._id, created.name);
    if (created.users.length > 0) {
        await notificationService.addTopicSubscriber(
            created._id,
            created.users
        );
    }
}

/** On update: subscribes the users, creating the topic when it is missing. */
export async function ensureTopicAndSubscribers(
    notificationService: NotificationService,
    id: string,
    changes: { _id?: any; name?: string; users?: any[] }
): Promise<void> {
    const topic = await notificationService.getTopic(changes._id);
    if (!topic) {
        await notificationService.createTopic(id, changes.name ?? "");
    }
    await notificationService.addTopicSubscriber(id, changes.users ?? []);
}
