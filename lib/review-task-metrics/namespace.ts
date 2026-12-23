/**
 * INST-1 (#2491): `isCore` and `namespaceType` for a review task's namespace.
 *
 * A namespace is a tenant: `{ name, slug, users[] }` in the `namespaces`
 * collection (server/auth/name-space). The slug is what every task, claim and
 * claim review stores in `nameSpace`. Nothing in the data model says what
 * kind of tenant it is: there is no type field, and `Organization`
 * (server/organization) is not linked to a namespace. So the type comes from
 * an explicit slug → type map the team maintains, with a few conservative
 * rules for slugs that name their own purpose, and `unclassified` otherwise.
 *
 * `isCore` is exactly `nameSpace === "main"`, as the issue defines it.
 * Whether partner hubs count as core is an open question of the epic
 * (#2489); hubs get their own type so numbers can be read either way.
 */

export const CORE_NAMESPACE = "main";

export const NAMESPACE_TYPES = [
    "core",
    "hub",
    "workshop",
    "test",
    "event",
    "unclassified",
] as const;

export type NamespaceType = typeof NAMESPACE_TYPES[number];

export type NamespaceTypeMap = Record<string, NamespaceType>;

export interface NamespaceClassification {
    nameSpace: string | null;
    isCore: boolean;
    namespaceType: NamespaceType;
    /** Where the type came from; `default-rule` ones need a human look. */
    source: "core" | "map" | "default-rule" | "none";
    /** The token that triggered a default rule, when one did. */
    rule: string | null;
}

/**
 * Tokens that, as a whole word of the slug, name the namespace's purpose.
 * `test-environment` is the slug #2491 names. A hub is never inferred from
 * a slug: only the explicit map can say a namespace is an institution's.
 */
const DEFAULT_TOKEN_RULES: Array<{ type: NamespaceType; tokens: string[] }> = [
    { type: "test", tokens: ["test", "tests", "teste", "testes", "sandbox"] },
    {
        type: "workshop",
        tokens: ["workshop", "workshops", "oficina", "oficinas"],
    },
    {
        type: "event",
        tokens: ["event", "events", "evento", "eventos", "hackathon"],
    },
];

const stripDiacritics = (text: string) =>
    text.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

const slugTokens = (slug: string) =>
    stripDiacritics(slug.toLowerCase())
        .split(/[^a-z0-9]+/)
        .filter(Boolean);

export interface ClassifyNamespaceOptions {
    /** Explicit slug → type map. Wins over every default rule. */
    map?: NamespaceTypeMap;
    /** Set false to classify only through the map. Default true. */
    useDefaultRules?: boolean;
}

/**
 * Problems in a slug → type map: an unknown type, or anything that would
 * change what "core" means (`main` must be core, and nothing else may be).
 */
export function namespaceMapErrors(map: unknown): string[] {
    if (typeof map !== "object" || map === null || Array.isArray(map)) {
        return ["the namespace map must be an object of slug → type"];
    }
    const errors: string[] = [];
    for (const [slug, type] of Object.entries(map)) {
        if (!NAMESPACE_TYPES.includes(type as NamespaceType)) {
            errors.push(
                `"${slug}": unknown type "${String(
                    type
                )}" (expected one of ${NAMESPACE_TYPES.join(", ")})`
            );
        } else if (slug === CORE_NAMESPACE && type !== "core") {
            errors.push(`"${CORE_NAMESPACE}" is the core namespace`);
        } else if (slug !== CORE_NAMESPACE && type === "core") {
            errors.push(
                `"${slug}": only "${CORE_NAMESPACE}" is core (#2491); ` +
                    `use "hub" for a partner namespace`
            );
        }
    }
    return errors;
}

export function classifyNamespace(
    nameSpace: string | null | undefined,
    options: ClassifyNamespaceOptions = {}
): NamespaceClassification {
    const slug =
        typeof nameSpace === "string" && nameSpace.length > 0
            ? nameSpace
            : null;
    const unclassified: NamespaceClassification = {
        nameSpace: slug,
        isCore: false,
        namespaceType: "unclassified",
        source: "none",
        rule: null,
    };
    if (slug === null) {
        return unclassified;
    }
    if (slug === CORE_NAMESPACE) {
        return {
            ...unclassified,
            isCore: true,
            namespaceType: "core",
            source: "core",
        };
    }
    const mapped = options.map?.[slug];
    if (mapped && mapped !== "core" && NAMESPACE_TYPES.includes(mapped)) {
        return { ...unclassified, namespaceType: mapped, source: "map" };
    }
    if (options.useDefaultRules === false) {
        return unclassified;
    }
    const tokens = slugTokens(slug);
    const matches = DEFAULT_TOKEN_RULES.filter((rule) =>
        rule.tokens.some((token) => tokens.includes(token))
    );
    // A slug that names two purposes ("workshop-test") is not guessed.
    if (matches.length !== 1) {
        return unclassified;
    }
    const rule = matches[0];
    return {
        ...unclassified,
        namespaceType: rule.type,
        source: "default-rule",
        rule: rule.tokens.find((token) => tokens.includes(token)) ?? null,
    };
}
