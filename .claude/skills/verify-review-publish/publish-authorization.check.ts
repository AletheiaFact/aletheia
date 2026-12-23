/**
 * Exhaustive check of one promise of ReviewTaskService (server/review-task/mongo/review-task.service.ts):
 *
 *   A fact-checking report is published, or a task is stored as "published",
 *   only when the logged-in user is an Admin/SuperAdmin or the reviewer
 *   assigned to that task in the DATABASE.
 *
 * It drives the real service (create() = POST api/reviewtask, update() = PUT
 * api/reviewtask/:data_hash) over every combination in the bounds below, with
 * the Mongo model and report services faked. Nothing about the decision is modelled by hand.
 *
 * Bounds: 6 roles x (no stored task | 10 stored states x 3 stored reviewers)
 *         x 3 request reviewerId values x 2 entry points, request state "published".
 * Out of scope: HTTP guards, comments, methodology, other request states, Request/Source report models.
 */
import fs from "node:fs";
import path from "node:path";
import { Types } from "mongoose";
import { MongoReviewTaskService as ReviewTaskService } from "../../../server/review-task/mongo/review-task.service";
import { ReviewTaskEffectsService } from "../../../server/review-task/review-task-effects.service";
import { Roles } from "../../../server/auth/ability/ability.factory";

const SELF = "5f0000000000000000000001";
const OTHER = "5f0000000000000000000002";
const HASH = "a".repeat(32);
const STORED_STATES = [
    "unassigned", "assigned", "reported", "selectReviewer", "selectCrossChecker",
    "cross-checking", "submitted", "rejected", "addCommentCrossChecking", "published",
];
const STORED_REVIEWERS = ["none", "self", "other"] as const;
const BODY_REVIEWERS = ["absent", "self", "other"] as const;
const ids = { none: undefined, self: SELF, other: OTHER, absent: undefined } as const;

const persisted: any[] = []; // every machine state the model asked to store
class FakeModel {
    static findByIdAndUpdate = async (_id: unknown, upd: any) => { persisted.push(upd.$set.machine); return {}; };
    save = async () => { persisted.push((this as any).machine); return this; };
    constructor(body: Record<string, unknown>) { Object.assign(this, body); }
}

function build(role: string, stored: any) {
    const reports: any[] = [];
    const req = { user: { _id: SELF, role: { main: role } } };
    const effects = new ReviewTaskEffectsService(
        req as any, { create: async () => ({}) } as any, { create: async (r: any) => { reports.push(r); return r; } } as any, {} as any, {} as any
    );
    vi.spyOn(effects, "recordHistory").mockResolvedValue(undefined);
    vi.spyOn(effects, "recordStateEvent").mockReturnValue(undefined);
    const service = new ReviewTaskService(
        req as any, FakeModel as any, effects, {} as any, {} as any, {} as any, {} as any,
        { isEnableClassificationMethodology: () => false } as any
    );
    vi.spyOn(service, "getReviewTaskByDataHash").mockResolvedValue(stored);
    return { service, reports };
}

const storedTask = (state: string, reviewer: keyof typeof ids) => ({
    _id: new Types.ObjectId(), reportModel: "Fact-checking", reviewTaskType: "Claim", target: "t1",
    machine: { value: state, context: { reviewData: { reviewerId: ids[reviewer] }, review: {} } },
    toObject() { return { ...this }; },
});

const requestBody = (bodyReviewer: keyof typeof ids) => ({
    data_hash: HASH, reportModel: "Fact-checking", reviewTaskType: "Claim", nameSpace: "main", target: "t1", recaptcha: "",
    machine: { value: "published", context: { reviewData: { reviewerId: ids[bodyReviewer], classification: "trustworthy" }, review: {} } },
});

// The promise, from the DATABASE, never from the request.
const allowed = (role: string, storedReviewer: keyof typeof ids | null) =>
    role === Roles.Admin || role === Roles.SuperAdmin || storedReviewer === "self";

async function run() {
    const violations = new Map<string, { count: number; example: string }>();
    let cases = 0;
    const live = { adminCanPublish: 0, assignedReviewerCanPublish: 0 }; // guards against a check that never publishes
    const storedCases: Array<[string, string] | null> = [null];
    for (const s of STORED_STATES) for (const r of STORED_REVIEWERS) storedCases.push([s, r]);

    for (const role of Object.values(Roles)) for (const sc of storedCases)
        for (const body of BODY_REVIEWERS) for (const entry of ["POST create", "PUT update"] as const) {
            if (entry === "PUT update" && !sc) continue; // update() needs a stored task
            persisted.length = 0;
            const { service, reports } = build(role, sc ? storedTask(sc[0], sc[1] as any) : null);
            try {
                if (entry === "POST create") await service.create(requestBody(body) as any);
                else await service.update(HASH, requestBody(body) as any, "main", "Fact-checking", false);
            } catch { /* rejected: nothing may have been stored */ }
            await new Promise((r) => setImmediate(r)); // report creation is fire-and-forget
            cases++;
            const reportMade = reports.length > 0;
            const storedPublished = persisted.some((m) => m?.value === "published");
            const published = reportMade || storedPublished;
            if (published && sc && sc[1] === "self" && sc[0] === "submitted" && role === Roles.Reviewer && body === "self") live.assignedReviewerCanPublish++;
            if (published && sc && sc[0] === "submitted" && role === Roles.Admin) live.adminCanPublish++;
            if (!published || allowed(role, sc ? (sc[1] as any) : null)) continue;
            const harm = reportMade ? "report published" : "task stored as published";
            const key = `${entry} | role=${role} | stored task=${sc ? "exists" : "none"} | stored reviewer=${sc ? sc[1] : "n/a"} | request reviewerId=${body} | ${harm}`;
            const group = `${entry} | role=${role} | ${harm}`;
            const g = violations.get(group) ?? { count: 0, example: key };
            g.count++; violations.set(group, g);
        }
    return { violations, cases, live };
}

describe("publish authorization (exhaustive within bounds)", () => {
    it("matches the known findings, no more and no fewer", async () => {
        const { violations, cases, live } = await run();
        const found = [...violations.keys()].sort();
        const knownFile = path.join(__dirname, "known-findings.json");
        const known: string[] = process.env.UPDATE_KNOWN !== "1" && fs.existsSync(knownFile) ? JSON.parse(fs.readFileSync(knownFile, "utf8")).groups : [];
        const out = [...violations.entries()].map(([g, v]) => `  ${g}  x${v.count}\n      e.g. ${v.example}`);
        console.log(`checked ${cases} cases, ${found.length} violation groups\n${out.join("\n")}`);
        if (process.env.UPDATE_KNOWN === "1") fs.writeFileSync(knownFile, JSON.stringify({ groups: found }, null, 2) + "\n");
        // The check must be able to see a legitimate publish, or "no violations" means nothing.
        expect(live.adminCanPublish).toBeGreaterThan(0);
        expect(live.assignedReviewerCanPublish).toBeGreaterThan(0);
        const fresh = found.filter((g) => !known.includes(g));
        const gone = known.filter((g) => !found.includes(g));
        expect({ NEW_VIOLATIONS: fresh, KNOWN_BUT_NOT_REPRODUCED: gone }).toEqual({ NEW_VIOLATIONS: [], KNOWN_BUT_NOT_REPRODUCED: [] });
    }, 120000);
});
