/**
 * One flat record per claim, for the counts that are about claims rather
 * than review tasks (how many claims a namespace or a year holds).
 */
import {
    classifyNamespace,
    NamespaceType,
    NamespaceTypeMap,
} from "./namespace";
import { objectIdTimeMs, toEpochMs, toIdString, toIso } from "./normalize";
import type { TargetInput } from "./types";

export interface ClaimRecord {
    claimId: string;
    nameSpace: string | null;
    isCore: boolean;
    namespaceType: NamespaceType;
    createdAt: string | null;
    /** UTC year the claim was created in. */
    cohortYear: number | null;
    isDeleted: boolean;
    isHidden: boolean;
}

export interface BuildClaimRecordOptions {
    asOfMs: number;
    namespaceMap?: NamespaceTypeMap;
    useDefaultNamespaceRules?: boolean;
}

export type BuildClaimRecordResult =
    | { record: ClaimRecord; skipped: null }
    | {
          record: null;
          skipped: "claim-id-unreadable" | "created-after-cut-off";
      };

export function buildClaimRecord(
    claim: TargetInput,
    options: BuildClaimRecordOptions
): BuildClaimRecordResult {
    const claimId = toIdString(claim._id);
    if (!claimId) {
        return { record: null, skipped: "claim-id-unreadable" };
    }
    const createdAtMs = toEpochMs(claim.createdAt) ?? objectIdTimeMs(claimId);
    if (createdAtMs !== null && createdAtMs > options.asOfMs) {
        return { record: null, skipped: "created-after-cut-off" };
    }
    const namespace = classifyNamespace(
        // A claim saved before namespaces existed has none; the schema
        // default is `main` and a 2024 migration wrote it, but a row that
        // still lacks it is reported as missing, not assumed.
        typeof claim.nameSpace === "string" ? claim.nameSpace : null,
        {
            map: options.namespaceMap,
            useDefaultRules: options.useDefaultNamespaceRules,
        }
    );
    return {
        record: {
            claimId,
            nameSpace: namespace.nameSpace,
            isCore: namespace.isCore,
            namespaceType: namespace.namespaceType,
            createdAt: toIso(createdAtMs),
            cohortYear:
                createdAtMs === null
                    ? null
                    : new Date(createdAtMs).getUTCFullYear(),
            isDeleted: claim.isDeleted === true,
            isHidden: claim.isHidden === true,
        },
        skipped: null,
    };
}
