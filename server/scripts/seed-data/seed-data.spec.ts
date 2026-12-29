import { claims as seedClaims } from "./claims.json";
import * as queue from "./queue.json";
import { reviews as seedReviews } from "./reviews.json";
import { requests } from "./verification-requests.json";
import { findImpactArea } from "../../topic/constants/impact-areas";
import { VerificationRequestStatus } from "../../verification-request/dto/types";

const titles = new Set(seedClaims.map((c) => c.title.trim()));

describe("seed data", () => {
    it("links every review to a seeded claim", () => {
        for (const review of seedReviews) {
            expect(titles.has(review.claimTitle.trim())).toBe(true);
        }
    });

    it("links every queue scenario to a seeded claim", () => {
        for (const scenario of queue.scenarios) {
            expect(titles.has(scenario.claimTitle.trim())).toBe(true);
        }
    });

    it("gives every board column a verification request with a known impact area", () => {
        const statuses = new Set(requests.map((r) => r.status));
        expect(statuses).toEqual(
            new Set([
                VerificationRequestStatus.PRE_TRIAGE,
                VerificationRequestStatus.IN_TRIAGE,
                VerificationRequestStatus.POSTED,
            ])
        );
        // create() drops an unknown area without failing.
        for (const { impactArea } of requests) {
            if (impactArea) expect(findImpactArea(impactArea)).toBeDefined();
        }
    });
});
