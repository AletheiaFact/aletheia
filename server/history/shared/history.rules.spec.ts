import { HistoryType, TargetModel } from "../types/history.enums";
import {
    canHaveHideDescription,
    hideDescription,
    historyPagination,
    visibilityChange,
} from "./history.rules";

describe("history rules", () => {
    it("historyPagination defaults and clamps", () => {
        expect(historyPagination({})).toEqual({
            page: 0,
            pageSize: 10,
            descending: false,
        });
        expect(
            historyPagination({ page: -2, pageSize: -5, order: "desc" })
        ).toEqual({ page: 0, pageSize: 1, descending: true });
        expect(
            historyPagination({ page: "2", pageSize: "nope" } as any)
        ).toEqual({ page: 2, pageSize: 10, descending: false });
    });

    it("canHaveHideDescription needs an id and hidden content", () => {
        expect(canHaveHideDescription({ _id: "a", isHidden: true })).toBe(true);
        expect(canHaveHideDescription({ _id: "a", isHidden: false })).toBe(
            false
        );
        expect(canHaveHideDescription({ isHidden: true })).toBe(false);
        expect(canHaveHideDescription(undefined as any)).toBe(false);
    });

    it("hideDescription reads the first entry", () => {
        const entry = (after: any) => ({
            _id: "1",
            targetId: "2",
            targetModel: TargetModel.Claim,
            type: HistoryType.Hide,
            details: { after },
            date: new Date(),
        });
        expect(hideDescription([entry({ description: "spam" })])).toBe("spam");
        expect(hideDescription([entry(null)])).toBe("");
        expect(hideDescription([])).toBe("");
    });

    it("visibilityChange keeps the reason of a hide only", () => {
        expect(visibilityChange(true, "spam")).toEqual({
            type: HistoryType.Hide,
            after: { isHidden: true, description: "spam" },
            before: { isHidden: false },
        });
        expect(visibilityChange(false, "spam")).toEqual({
            type: HistoryType.Unhide,
            after: { isHidden: false },
            before: { isHidden: true },
        });
    });
});
