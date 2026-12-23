/**
 * Backend-neutral reference to an entity: its id as a string, or an id-shaped
 * object with a meaningful toString (Mongo ObjectId instances qualify).
 */
export type EntityRef = string | { toString(): string };
