/**
 * Tolerant readers for the value shapes a review task or history row can
 * carry, whichever way it reached us: a mongoose document (ObjectId, Date),
 * `mongoexport` Extended JSON (canonical or relaxed), or a `mongodump` BSON
 * document. Every reader returns `null` for a shape it does not understand;
 * callers count and list those rows instead of guessing.
 */

const HEX24 = /^[0-9a-f]{24}$/i;
// mongoexport's legacy (v1) strict mode writes offsets without a colon.
const OFFSET_WITHOUT_COLON = /([+-]\d{2})(\d{2})$/;
const ISO_LIKE = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?)?/;

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

/** A 24-hex id as a lowercase string, from any of the shapes ids come in. */
export function toIdString(value: unknown): string | null {
    if (typeof value === "string") {
        return HEX24.test(value) ? value.toLowerCase() : null;
    }
    if (!isRecord(value)) {
        return null;
    }
    if (typeof value.$oid === "string") {
        return toIdString(value.$oid);
    }
    if (typeof value.toHexString === "function") {
        return toIdString(value.toHexString());
    }
    // A populated reference ({ _id, name }): only the id is read.
    if (value._id !== undefined && value._id !== value) {
        return toIdString(value._id);
    }
    return null;
}

/** Ids of a list that may mix the shapes above; unreadable members are dropped. */
export function toIdList(value: unknown): string[] {
    if (!Array.isArray(value)) {
        const single = toIdString(value);
        return single ? [single] : [];
    }
    const ids: string[] = [];
    for (const member of value) {
        const id = toIdString(member);
        if (id && !ids.includes(id)) {
            ids.push(id);
        }
    }
    return ids;
}

/** Milliseconds since the epoch, from a Date, a number, ISO text or EJSON. */
export function toEpochMs(value: unknown): number | null {
    if (value instanceof Date) {
        const ms = value.getTime();
        return Number.isFinite(ms) ? ms : null;
    }
    if (typeof value === "number") {
        return Number.isFinite(value) ? value : null;
    }
    if (typeof value === "string") {
        if (!ISO_LIKE.test(value)) {
            return null;
        }
        const ms = Date.parse(value.replace(OFFSET_WITHOUT_COLON, "$1:$2"));
        return Number.isFinite(ms) ? ms : null;
    }
    if (!isRecord(value)) {
        return null;
    }
    if (value.$date !== undefined) {
        return toEpochMs(value.$date);
    }
    if (typeof value.$numberLong === "string") {
        const ms = Number(value.$numberLong);
        return Number.isFinite(ms) ? ms : null;
    }
    return null;
}

/** Creation time embedded in an ObjectId (second precision). */
export function objectIdTimeMs(id: string | null): number | null {
    if (!id || !HEX24.test(id)) {
        return null;
    }
    return parseInt(id.slice(0, 8), 16) * 1000;
}

export function toIso(ms: number): string;
export function toIso(ms: number | null): string | null;
export function toIso(ms: number | null): string | null {
    return ms === null ? null : new Date(ms).toISOString();
}

/** A boolean from a plain or EJSON value; `null` when it is neither. */
export function toBoolean(value: unknown): boolean | null {
    return typeof value === "boolean" ? value : null;
}

export interface ParsedMachineValue {
    /** Top-level workflow state, e.g. `assigned`, `cross-checking`. */
    state: string;
    /** `draft` / `undraft` for a compound value, otherwise null. */
    substate: string | null;
    form: "plain" | "compound";
}

/**
 * XState's persisted `state.value`: a plain string for an atomic state, or a
 * one-key object for a compound one (`{ assigned: "draft" }`). Anything else
 * (empty, array, several keys, nested deeper) is not a value any code path
 * writes and is reported as unreadable.
 */
export function parseMachineValue(value: unknown): ParsedMachineValue | null {
    if (typeof value === "string") {
        return value.length > 0
            ? { state: value, substate: null, form: "plain" }
            : null;
    }
    if (!isRecord(value)) {
        return null;
    }
    const keys = Object.keys(value);
    if (keys.length !== 1) {
        return null;
    }
    const substate = value[keys[0]];
    if (typeof substate !== "string" || substate.length === 0) {
        return null;
    }
    return { state: keys[0], substate, form: "compound" };
}

export { isRecord };
