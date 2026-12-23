import { withSerializedId, withVirtualId } from "./entity-id";

describe("withVirtualId", () => {
    it("is readable but absent from JSON and spreads", () => {
        const entity = withVirtualId({ _id: "a", name: "n" });
        expect(entity.id).toBe("a");
        expect(JSON.parse(JSON.stringify(entity))).toEqual({
            _id: "a",
            name: "n",
        });
        expect({ ...entity }).toEqual({ _id: "a", name: "n" });
    });

    it("hides an id column that came with the row", () => {
        const row = { _id: "a", id: "a" };
        expect(JSON.stringify(withVirtualId(row))).toBe('{"_id":"a"}');
    });
});

describe("withSerializedId", () => {
    it("puts id in the JSON, also when it was hidden", () => {
        const entity = withSerializedId(withVirtualId({ _id: "a" }));
        expect(JSON.parse(JSON.stringify(entity))).toEqual({
            _id: "a",
            id: "a",
        });
    });
});
