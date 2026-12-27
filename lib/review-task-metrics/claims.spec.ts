import { buildClaimRecord } from "./claims";
import { oid } from "./fixtures/history-shapes";

const asOfMs = Date.parse("2026-07-03T23:59:59.999Z");

describe("buildClaimRecord", () => {
    it("reads the namespace, the creation year and the visibility flags", () => {
        const _id = { $oid: oid("2024-05-02T10:00:00Z", 1) };

        expect(
            buildClaimRecord(
                {
                    _id,
                    nameSpace: "oficina-2024",
                    createdAt: { $date: "2024-05-02T10:00:00Z" },
                    isHidden: true,
                },
                { asOfMs }
            )
        ).toEqual({
            record: {
                claimId: oid("2024-05-02T10:00:00Z", 1),
                nameSpace: "oficina-2024",
                isCore: false,
                namespaceType: "workshop",
                createdAt: "2024-05-02T10:00:00.000Z",
                cohortYear: 2024,
                isDeleted: false,
                isHidden: true,
            },
            skipped: null,
        });
    });

    it("dates a claim without createdAt by its id, and does not assume a missing namespace", () => {
        const { record } = buildClaimRecord(
            { _id: oid("2023-12-31T23:59:59Z", 1) },
            { asOfMs }
        );

        expect(record).toMatchObject({
            cohortYear: 2023,
            nameSpace: null,
            isCore: false,
            namespaceType: "unclassified",
        });
    });

    it("skips an unreadable id and a claim newer than the cut-off", () => {
        expect(buildClaimRecord({ _id: null }, { asOfMs }).skipped).toBe(
            "claim-id-unreadable"
        );
        expect(
            buildClaimRecord(
                { _id: oid("2026-08-01T00:00:00Z", 1) },
                { asOfMs }
            ).skipped
        ).toBe("created-after-cut-off");
    });
});
