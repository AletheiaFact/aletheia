/**
 * Gives an entity the `id` Mongoose documents have: code can read it, but it
 * is not enumerable, so JSON responses and spreads carry only `_id`.
 * An entity whose Mongo schema serializes virtuals sets a plain `id` instead.
 */
export function withVirtualId<T extends { _id?: any }>(
    entity: T
): T & { readonly id: string } {
    return Object.defineProperty(entity, "id", {
        value: entity._id,
        enumerable: false,
        configurable: true,
        writable: true,
    }) as T & { readonly id: string };
}

/**
 * The entity with `id` in its JSON too, like a Mongoose document whose schema
 * serializes virtuals (`toJSON: { virtuals: true }`).
 */
export function withSerializedId<T extends { _id?: any }>(
    entity: T
): T & { id: string } {
    return { ...entity, id: entity._id };
}
