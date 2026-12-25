import { randomUUID } from "crypto";
import { PostgresBadgeService } from "./postgres/badge.service";
import { getTestDrizzle, resetTestDrizzle } from "../tests/postgres-setup";

describe.skipIf(process.env.DB_TYPE !== "postgres")(
    "badge postgres-only",
    () => {
        let service: PostgresBadgeService;

        beforeEach(async () => {
            await resetTestDrizzle();
            service = new PostgresBadgeService(await getTestDrizzle());
        });

        it("rejects a non-uuid image id (Mongo throws BSONError on a non-ObjectId)", async () => {
            await expect(
                service.create({
                    name: "x",
                    description: "y",
                    image: { _id: "not-a-uuid" },
                })
            ).rejects.toThrow();
        });

        it("exposes id and image, and serializes no column of its own", async () => {
            const imageId = randomUUID();
            const created: any = await service.create({
                name: "x",
                description: "y",
                image: { _id: imageId },
            });
            expect(created._id).toBe(created.id);
            expect(created.image).toBe(imageId);
            expect(Object.keys(JSON.parse(JSON.stringify(created)))).toEqual([
                "_id",
                "name",
                "description",
                "image",
                "createdAt",
                "updatedAt",
            ]);
        });
    }
);
