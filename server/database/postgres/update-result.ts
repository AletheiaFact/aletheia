/** What the Mongo driver answers to an update, which some routes send on. */
export type UpdateResult = {
    acknowledged: boolean;
    matchedCount: number;
    modifiedCount: number;
    upsertedCount: number;
    upsertedId: null;
};

export const updateResult = (rows: number): UpdateResult => ({
    acknowledged: true,
    matchedCount: rows,
    modifiedCount: rows,
    upsertedCount: 0,
    upsertedId: null,
});
