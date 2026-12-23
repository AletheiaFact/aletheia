const UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Whether an id can match a uuid column at all. */
export const isUuid = (id: unknown): id is string =>
    typeof id === "string" && UUID_RE.test(id);

/** SQLSTATE 22P02 on a uuid column: the id can never match, so reads treat it as missing. */
export function isInvalidUuidError(error: unknown): boolean {
    const e = error as any;
    return [e, e?.cause].some(
        (c) =>
            c &&
            (c.code === "22P02" ||
                /invalid input syntax for type uuid/.test(
                    String(c.message ?? "")
                ))
    );
}

/** Strictly a malformed uuid: 22P02 alone also covers numbers, enums and json. */
export function isUuidSyntaxError(error: unknown): boolean {
    const e = error as any;
    return [e, e?.cause].some((c) =>
        /invalid input syntax for type uuid/.test(String(c?.message ?? ""))
    );
}
