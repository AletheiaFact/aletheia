import { Types } from "mongoose";
import { toEntityUuid } from "./entity-uuid";

const HEX = "507f1f77bcf86cd799439011";
const HEX_UUID = "a10cef10-b008-5ed7-b5fb-7a1144f53992";

describe("toEntityUuid", () => {
    it("keeps a uuid, lower-cased", () => {
        expect(toEntityUuid(HEX_UUID.toUpperCase())).toBe(HEX_UUID);
    });

    it("maps a legacy ObjectId, as a string or an instance", () => {
        expect(toEntityUuid(HEX)).toBe(HEX_UUID);
        expect(toEntityUuid(new Types.ObjectId(HEX))).toBe(HEX_UUID);
    });

    it.each([
        undefined,
        null,
        "",
        "undefined",
        "507f1f77bcf8",
        ` ${HEX}`,
        `${HEX}\n`,
        `${HEX_UUID}' OR 1=1`,
        12,
        {},
        [HEX],
        { $ne: null },
    ])("is null for %j", (value) => {
        expect(toEntityUuid(value)).toBeNull();
    });
});
