import { classifyNamespace, namespaceMapErrors } from "./namespace";

describe("classifyNamespace (INST-1, #2491)", () => {
    it('isCore is exactly nameSpace === "main"', () => {
        expect(classifyNamespace("main")).toMatchObject({
            isCore: true,
            namespaceType: "core",
            source: "core",
        });
        for (const slug of [
            "Main",
            "main ",
            "main-2",
            "maintenance",
            "hub-main",
        ]) {
            expect(classifyNamespace(slug).isCore).toBe(false);
        }
    });

    it("a missing namespace is not core and not classified", () => {
        for (const slug of [undefined, null, ""]) {
            expect(classifyNamespace(slug)).toMatchObject({
                nameSpace: null,
                isCore: false,
                namespaceType: "unclassified",
                source: "none",
            });
        }
    });

    it("the explicit map decides, and hub exists only through it", () => {
        const map = {
            "ufsc-jornalismo": "hub",
            "curso-2025": "workshop",
        } as const;
        expect(classifyNamespace("ufsc-jornalismo", { map })).toMatchObject({
            isCore: false,
            namespaceType: "hub",
            source: "map",
        });
        expect(classifyNamespace("curso-2025", { map }).namespaceType).toBe(
            "workshop"
        );
        expect(classifyNamespace("ufsc-jornalismo").namespaceType).toBe(
            "unclassified"
        );
    });

    it("the map wins over a default rule", () => {
        expect(
            classifyNamespace("test-environment", {
                map: { "test-environment": "event" },
            })
        ).toMatchObject({ namespaceType: "event", source: "map" });
    });

    it("the map cannot change what core means", () => {
        expect(
            classifyNamespace("main", { map: { main: "test" } }).namespaceType
        ).toBe("core");
        expect(
            classifyNamespace("partner", { map: { partner: "core" } })
        ).toMatchObject({ isCore: false, namespaceType: "unclassified" });
        expect(namespaceMapErrors({ main: "test" })).toHaveLength(1);
        expect(namespaceMapErrors({ partner: "core" })).toHaveLength(1);
        expect(namespaceMapErrors({ partner: "campus" })).toHaveLength(1);
        expect(namespaceMapErrors(["partner"])).toHaveLength(1);
        expect(namespaceMapErrors({ main: "core", partner: "hub" })).toEqual(
            []
        );
    });

    it("default rules read a whole word of the slug, in pt or en, and say which", () => {
        expect(classifyNamespace("test-environment")).toMatchObject({
            namespaceType: "test",
            source: "default-rule",
            rule: "test",
        });
        expect(classifyNamespace("oficina-unb-2024")).toMatchObject({
            namespaceType: "workshop",
            rule: "oficina",
        });
        expect(classifyNamespace("Workshop_Checagem").namespaceType).toBe(
            "workshop"
        );
        expect(classifyNamespace("hackathon-2025").namespaceType).toBe("event");
    });

    it("does not guess: partial words, two purposes, or unknown slugs stay unclassified", () => {
        for (const slug of [
            "contest",
            "latest-news",
            "protesto",
            "workshop-test",
            "ufmg",
            "eventual",
        ]) {
            expect(classifyNamespace(slug)).toMatchObject({
                namespaceType: "unclassified",
                source: "none",
            });
        }
    });

    it("default rules can be switched off", () => {
        expect(
            classifyNamespace("test-environment", { useDefaultRules: false })
                .namespaceType
        ).toBe("unclassified");
    });
});
