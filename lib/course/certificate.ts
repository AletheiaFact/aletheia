import { CURRICULUM } from "./curriculum";
import { computeProgress, Evidence } from "./progress";

export interface CertificateInput {
    code: string;
    studentName: string;
    cohortName: string;
    institution: string;
    instructorName: string;
    cities: string[];
    startDate: string;
    endDate: string;
    issuedAt: string;
    evidence: Evidence;
}

export interface CertificateSnapshot
    extends Omit<CertificateInput, "evidence"> {
    hours: number;
    communityHours: number;
    activities: { title: string; hours: number; community: boolean }[];
}

/**
 * Frozen at issue time, so later changes to the course never rewrite a
 * certificate someone already handed in. Throws if the course is unfinished.
 */
export function buildCertificate(input: CertificateInput): CertificateSnapshot {
    const { evidence, ...rest } = input;
    const progress = computeProgress(evidence);
    if (!progress.complete) {
        throw new Error("Course not complete");
    }
    return {
        ...rest,
        hours: progress.hours,
        communityHours: progress.communityHours,
        activities: CURRICULUM.map(({ title, hours, community }) => ({
            title,
            hours,
            community,
        })),
    };
}

/** Key-order independent text of the snapshot, for hashing. */
export const canonicalCertificate = (snapshot: CertificateSnapshot): string =>
    JSON.stringify(snapshot, (_key, value) =>
        value && typeof value === "object" && !Array.isArray(value)
            ? Object.fromEntries(
                  Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))
              )
            : value
    );
