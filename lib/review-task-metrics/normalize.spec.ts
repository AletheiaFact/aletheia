import {
    objectIdTimeMs,
    parseMachineValue,
    toEpochMs,
    toIdList,
    toIdString,
} from "./normalize";

const HEX = "64B7f0c2e1a2b3c4d5e6f701";
const lower = HEX.toLowerCase();

describe("toIdString", () => {
    it("reads a hex string, Extended JSON, an ObjectId-like object and a populated reference", () => {
        expect(toIdString(HEX)).toBe(lower);
        expect(toIdString({ $oid: HEX })).toBe(lower);
        expect(toIdString({ toHexString: () => HEX })).toBe(lower);
        expect(toIdString({ _id: { $oid: HEX }, name: "x" })).toBe(lower);
    });

    it("returns null for anything else, without looping on a self-referencing _id", () => {
        const selfReferencing: Record<string, unknown> = {};
        selfReferencing._id = selfReferencing;
        for (const value of [
            null,
            undefined,
            "",
            "abc",
            12,
            [],
            {},
            selfReferencing,
            "f47ac10b-58cc-4372-a567-0e02b2c3d479",
        ]) {
            expect(toIdString(value)).toBeNull();
        }
    });

    it("toIdList drops unreadable members and duplicates, and accepts a single id", () => {
        expect(toIdList([HEX, { $oid: HEX }, "nope", null])).toEqual([lower]);
        expect(toIdList(HEX)).toEqual([lower]);
        expect(toIdList(undefined)).toEqual([]);
    });
});

describe("toEpochMs", () => {
    const ms = Date.UTC(2024, 2, 1, 10, 0, 0);

    it("reads a Date, a number and ISO text", () => {
        expect(toEpochMs(new Date(ms))).toBe(ms);
        expect(toEpochMs(ms)).toBe(ms);
        expect(toEpochMs("2024-03-01T10:00:00.000Z")).toBe(ms);
        expect(toEpochMs("2024-03-01T07:00:00.000-03:00")).toBe(ms);
    });

    it("reads relaxed, canonical and legacy Extended JSON dates", () => {
        expect(toEpochMs({ $date: "2024-03-01T10:00:00Z" })).toBe(ms);
        expect(toEpochMs({ $date: { $numberLong: String(ms) } })).toBe(ms);
        expect(toEpochMs({ $date: ms })).toBe(ms);
        // mongoexport before 4.2 wrote the offset without a colon.
        expect(toEpochMs({ $date: "2024-03-01T07:00:00.000-0300" })).toBe(ms);
    });

    it("returns null for what is not a date", () => {
        for (const value of [
            null,
            undefined,
            "",
            "yesterday",
            "12",
            NaN,
            new Date("x"),
            {},
            { $date: "x" },
            true,
        ]) {
            expect(toEpochMs(value)).toBeNull();
        }
    });

    it("reads the creation second out of an ObjectId", () => {
        // 0x60000000 s = 1 610 612 736 s = 2021-01-14T08:25:36Z
        expect(objectIdTimeMs("60000000" + "0".repeat(16))).toBe(
            Date.UTC(2021, 0, 14, 8, 25, 36)
        );
        expect(objectIdTimeMs("nope")).toBeNull();
        expect(objectIdTimeMs(null)).toBeNull();
    });
});

describe("parseMachineValue", () => {
    it("reads a plain state and a compound one", () => {
        expect(parseMachineValue("reported")).toEqual({
            state: "reported",
            substate: null,
            form: "plain",
        });
        expect(parseMachineValue({ assigned: "draft" })).toEqual({
            state: "assigned",
            substate: "draft",
            form: "compound",
        });
    });

    it("refuses every other shape instead of guessing", () => {
        for (const value of [
            undefined,
            null,
            "",
            0,
            [],
            ["assigned"],
            {},
            { assigned: "draft", reported: "draft" },
            { assigned: { draft: "x" } },
            { assigned: "" },
            { assigned: null },
        ]) {
            expect(parseMachineValue(value)).toBeNull();
        }
    });
});
