/**
 * Category of a namespace, so reports can tell production data (`main`) from
 * workshop, course, event and test data without guessing from the slug.
 *
 * Isomorphic: no Nest, mongoose or React imports.
 */
export const NAMESPACE_TYPES = [
    "core",
    "workshop",
    "test",
    "event",
    "course",
] as const;
export type NamespaceType = typeof NAMESPACE_TYPES[number];

/** `core` belongs to `main` alone, so it can never be stored by hand. */
export const ASSIGNABLE_NAMESPACE_TYPES = [
    "workshop",
    "test",
    "event",
    "course",
] as const;
export type AssignableNamespaceType = typeof ASSIGNABLE_NAMESPACE_TYPES[number];

export const CORE_NAMESPACE_SLUG = "main";

/**
 * Category of a non-main slug that names none. Namespaces outside `main` are
 * opened for groups in training, so `workshop` is the likeliest one, and it
 * keeps the data out of production numbers. `test` would write off real work
 * as throwaway. Store a `type` on the namespace when the guess is wrong.
 */
export const FALLBACK_NAMESPACE_TYPE: AssignableNamespaceType = "workshop";

// Whole words of the slug, in order of precedence: "workshop-teste" is a
// test. Partial matches are ignored, so "contest" is not a test.
const SLUG_WORDS: [AssignableNamespaceType, string[]][] = [
    ["test", ["test", "tests", "teste", "testes"]],
    ["workshop", ["workshop", "workshops", "oficina", "oficinas"]],
    ["course", ["course", "courses", "curso", "cursos"]],
    ["event", ["event", "events", "evento", "eventos"]],
];

const isAssignableNamespaceType = (
    type: unknown
): type is AssignableNamespaceType =>
    (ASSIGNABLE_NAMESPACE_TYPES as readonly unknown[]).includes(type);

/** Whether the data of this namespace counts in production metrics. */
export const isCoreNamespace = (slug?: string | null): boolean =>
    slug === CORE_NAMESPACE_SLUG;

/**
 * `main` is always `core`, and nothing else is. Any other namespace uses its
 * stored type when it has a valid one, then the words of its slug, then
 * FALLBACK_NAMESPACE_TYPE.
 */
export function getNamespaceType({
    slug,
    type,
}: {
    slug?: string | null;
    type?: string | null;
}): NamespaceType {
    if (isCoreNamespace(slug)) {
        return "core";
    }
    if (isAssignableNamespaceType(type)) {
        return type;
    }
    const words = (slug ?? "").toLowerCase().split(/[^a-z0-9]+/);
    const match = SLUG_WORDS.find(([, candidates]) =>
        candidates.some((candidate) => words.includes(candidate))
    );
    return match?.[0] ?? FALLBACK_NAMESPACE_TYPE;
}
