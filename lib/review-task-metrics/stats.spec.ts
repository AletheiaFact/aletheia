import { quantile, round } from "./stats";

describe("quantile", () => {
    it("interpolates linearly between ranks", () => {
        expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5);
        expect(quantile([1, 2, 3, 4], 0.25)).toBe(1.75);
        expect(quantile([1, 2, 3, 4], 0.75)).toBe(3.25);
        expect(quantile([10, 0, 5], 0.5)).toBe(5);
        expect(quantile([7], 0.25)).toBe(7);
    });

    it("is null for an empty sample and does not reorder its input", () => {
        const values = [3, 1, 2];
        expect(quantile([], 0.5)).toBeNull();
        quantile(values, 0.5);
        expect(values).toEqual([3, 1, 2]);
    });

    it("round keeps the decimals asked for and never returns -0", () => {
        expect(round(65.996, 2)).toBe(66);
        expect(round(0.33333, 4)).toBe(0.3333);
        expect(Object.is(round(-0.001, 2), 0)).toBe(true);
    });
});
