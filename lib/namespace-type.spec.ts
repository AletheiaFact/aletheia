import {
    FALLBACK_NAMESPACE_TYPE,
    getNamespaceType,
    isCoreNamespace,
} from "./namespace-type";

describe("isCoreNamespace", () => {
    it("is true only for main", () => {
        expect(isCoreNamespace("main")).toBe(true);
        for (const slug of ["Main", "main-2", "test-environment", "", null]) {
            expect(isCoreNamespace(slug)).toBe(false);
        }
        expect(isCoreNamespace(undefined)).toBe(false);
    });
});

describe("getNamespaceType", () => {
    it("is always core for main, whatever is stored", () => {
        expect(getNamespaceType({ slug: "main" })).toBe("core");
        expect(getNamespaceType({ slug: "main", type: "test" })).toBe("core");
    });

    it("prefers the stored type to the slug", () => {
        expect(getNamespaceType({ slug: "workshop-usp", type: "course" })).toBe(
            "course"
        );
    });

    it.each([
        ["test-environment", "test"],
        ["ambiente-de-teste", "test"],
        ["workshop", "workshop"],
        ["oficina-unb-2024", "workshop"],
        ["curso-de-extensao", "course"],
        ["evento-eleicoes", "event"],
    ])("derives %s as %s", (slug, type) => {
        expect(getNamespaceType({ slug })).toBe(type);
    });

    it("lets test win when the slug names two categories", () => {
        expect(getNamespaceType({ slug: "workshop-teste" })).toBe("test");
    });

    it("only matches whole words", () => {
        expect(getNamespaceType({ slug: "contest" })).toBe(
            FALLBACK_NAMESPACE_TYPE
        );
        expect(getNamespaceType({ slug: "discourse" })).toBe(
            FALLBACK_NAMESPACE_TYPE
        );
    });

    it("never treats another namespace as core", () => {
        expect(FALLBACK_NAMESPACE_TYPE).not.toBe("core");
        for (const slug of ["universidade-x", "main-2", "core", "", null]) {
            expect(getNamespaceType({ slug })).toBe(FALLBACK_NAMESPACE_TYPE);
            expect(getNamespaceType({ slug, type: "core" })).toBe(
                FALLBACK_NAMESPACE_TYPE
            );
        }
    });

    it("derives from the slug when the stored type is empty or unknown", () => {
        for (const type of [null, "", "banana"]) {
            expect(getNamespaceType({ slug: "test-environment", type })).toBe(
                "test"
            );
        }
    });
});
