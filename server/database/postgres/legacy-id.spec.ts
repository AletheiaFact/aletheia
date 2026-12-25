import { describe, expect, it } from "vitest";
import { isLegacyIdHex, legacyIdToUuid } from "./legacy-id";

describe("legacyIdToUuid", () => {
    // Reference values from Python's uuid.uuid5(namespace, hex).
    it.each([
        ["507f1f77bcf86cd799439011", "a10cef10-b008-5ed7-b5fb-7a1144f53992"],
        ["000000000000000000000000", "04c48a2f-b373-5d3f-99f9-9f50c6c259ae"],
        ["ffffffffffffffffffffffff", "4ec499f5-1af5-5f80-9516-136a16e40014"],
    ])("derives the standard uuid v5 of %s", (hex, uuid) => {
        expect(legacyIdToUuid(hex)).toBe(uuid);
    });

    it("gives one uuid for both spellings of an id", () => {
        expect(legacyIdToUuid("507F1F77BCF86CD799439011")).toBe(
            legacyIdToUuid("507f1f77bcf86cd799439011")
        );
    });

    it.each(["", "507f1f77bcf86cd79943901", "zzzf1f77bcf86cd799439011", null])(
        "throws on %j, which is not an ObjectId",
        (value) => {
            expect(isLegacyIdHex(value)).toBe(false);
            expect(() => legacyIdToUuid(value as string)).toThrow(TypeError);
        }
    );
});
