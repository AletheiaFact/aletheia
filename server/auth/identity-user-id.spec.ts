import { legacyIdToUuid } from "../database/postgres/legacy-id";
import { resolveIdentityUserId } from "./identity-user-id";

const LEGACY_ID = "507f1f77bcf86cd799439011";
const UUID = "5f0f7c52-6c0e-4c57-9d3e-000000000001";

describe("resolveIdentityUserId", () => {
    it("keeps the trait as is on Mongo", () => {
        expect(resolveIdentityUserId(LEGACY_ID, "mongodb")).toBe(LEGACY_ID);
        expect(resolveIdentityUserId(null, "mongodb")).toBeUndefined();
        expect(resolveIdentityUserId(undefined, "mongodb")).toBeUndefined();
    });

    it("accepts both id forms on Postgres", () => {
        expect(resolveIdentityUserId(UUID, "postgres")).toBe(UUID);
        expect(resolveIdentityUserId(LEGACY_ID, "postgres")).toBe(
            legacyIdToUuid(LEGACY_ID)
        );
    });

    it.each([undefined, null, "", "undefined", "admin", 1, {}, [UUID]])(
        "names no user for %j on Postgres",
        (value) => {
            expect(resolveIdentityUserId(value, "postgres")).toBeUndefined();
        }
    );
});
