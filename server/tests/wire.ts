import { ParityRecorder } from "./parity";

/** The value as a client receives it, after JSON serialization. */
export const toWire = (value: unknown): unknown =>
    value === undefined ? undefined : JSON.parse(JSON.stringify(value));

/**
 * Compares what the two backends put in the JSON answer. A plain
 * ParityRecorder reads documents with `toObject({ virtuals: false })`, so it
 * does not see an `id` or a column that only one backend serializes.
 */
export class WireRecorder extends ParityRecorder {
    record(key: string, backend: string, value: unknown) {
        super.record(key, backend, toWire(value));
    }
}
