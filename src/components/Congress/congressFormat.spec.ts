import { formatGap, formatShare, formatSittingDate } from "./congressFormat";

describe("congress formatting", () => {
    it("writes shares in the reader's language", () => {
        expect(formatShare(0.1234, "pt")).toBe("12,3%");
        expect(formatShare(0.1234, "en")).toBe("12.3%");
    });

    it("signs the gap both ways and never shows a signed zero", () => {
        expect(formatGap(0.021, "en")).toBe("+2.1");
        expect(formatGap(-0.021, "en")).toBe("\u22122.1");
        expect(formatGap(0, "en")).toBe("0.0");
        expect(formatGap(-0.0001, "en")).toBe("0.0");
    });

    it("shows the day in Brasília", () => {
        // 23:30 on the 4th in Brasília is already the 5th in UTC
        expect(formatSittingDate("2026-11-05T02:30:00.000Z", "en")).toBe(
            "Nov 4, 2026"
        );
        expect(formatSittingDate("2026-11-04T23:30:00-03:00", "en")).toBe(
            "Nov 4, 2026"
        );
    });

    it("keeps a date without a time on its own day", () => {
        expect(formatSittingDate("2026-11-01", "en")).toBe("Nov 1, 2026");
    });

    it("returns nothing for an invalid date", () => {
        expect(formatSittingDate("soon", "en")).toBe("");
    });
});
