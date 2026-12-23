import { toResponseHistoryItem } from "./history.rules";

describe("toResponseHistoryItem", () => {
    it("reduces the snapshots to the title or name", () => {
        const item: any = {
            _id: "h",
            type: "update",
            user: { _id: "u", name: "Ana" },
            details: {
                before: { name: "A", email: "a@example.com" },
                after: { title: "B", auditLog: [{}], content: "text" },
            },
        };
        expect(toResponseHistoryItem(item)).toEqual({
            ...item,
            details: { before: { name: "A" }, after: { title: "B" } },
        });
    });

    it("keeps a missing snapshot and an entry without details", () => {
        const deleted: any = {
            details: { before: { title: "A" }, after: null },
        };
        expect(toResponseHistoryItem(deleted)).toEqual(deleted);
        const plain: any = { type: "create" };
        expect(toResponseHistoryItem(plain)).toBe(plain);
    });
});
