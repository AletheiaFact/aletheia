import { BSON, Db, Document, MongoClient, ObjectId } from "mongodb";
import mongoose, { Connection, Model, Types } from "mongoose";
import {
    down,
    up,
} from "../../migrations/20261223120000-backfill-state-history-on-reviewtasks";
import {
    computeStageDurations,
    reconstructTimeline,
} from "../../lib/review-task-metrics";
import { MongoHistoryService } from "../history/mongo/history.service";
import {
    History,
    HistorySchema,
} from "../history/mongo/schemas/history.schema";
import {
    Comment,
    CommentSchema,
} from "../review-task/comment/mongo/schemas/comment.schema";
import { ReviewTaskEffectsService } from "../review-task/review-task-effects.service";
import { MongoReviewTaskQueueService } from "../review-task/mongo/review-task-queue.service";
import { MongoReviewTaskStageHistoryService } from "../review-task/mongo/review-task-stage-history.service";
import { MongoReviewTaskService } from "../review-task/mongo/review-task.service";
import {
    ReviewTask,
    ReviewTaskSchema,
} from "../review-task/mongo/schemas/review-task.schema";
import { User, UserSchema } from "../users/mongo/schemas/user.schema";

/**
 * `stateHistory` and `stageDurations` on a review task (#2492): what the
 * backfill migration stores, and what a live transition stores, is what
 * lib/review-task-metrics derives from the task's history rows.
 *
 * Runs against its own database so other specs' tasks are not in the way.
 */
const ADMIN = new ObjectId();
const WRITER = new ObjectId();
const CHECKER = new ObjectId();
const REVIEWER = new ObjectId();

const HOUR = 60 * 60 * 1000;
const T0 = Date.parse("2026-03-02T10:00:00.000Z");
const at = (hours: number) => new Date(T0 + hours * HOUR);

const UNDRAFT = { assigned: "undraft" };
const DRAFT = { assigned: "draft" };

let client: MongoClient;
let db: Db;
let connection: Connection;

beforeAll(async () => {
    const uri = `${process.env.MONGO_URI}-stage-history`;
    client = await MongoClient.connect(uri);
    db = client.db();
    await db.dropDatabase();
    connection = await mongoose.createConnection(uri).asPromise();
});

afterAll(async () => {
    await connection?.close();
    await client?.close();
});

/** The stored fields, in the terms of the library's own output. */
const storedView = (task: Document | null) =>
    task?.stateHistory === undefined
        ? null
        : {
              stateHistory: task.stateHistory.map((entry: Document) => ({
                  ...entry,
                  at: entry.at.getTime(),
                  byUserId: entry.byUserId?.toHexString() ?? null,
                  historyId: entry.historyId?.toHexString() ?? null,
              })),
              stageDurations: task.stageDurations,
          };

/** The library's output for a task and ALL its rows, unprojected. */
async function libraryView(taskId: ObjectId) {
    const task = await db.collection("reviewtasks").findOne({ _id: taskId });
    const rows = await db
        .collection("histories")
        .find({ targetId: taskId })
        .toArray();
    const { stateHistory } = reconstructTimeline(task!, rows);
    return stateHistory.length === 0
        ? null
        : {
              stateHistory: stateHistory.map((entry) => ({
                  from: entry.from,
                  to: entry.to,
                  at: entry.atMs,
                  byUserId: entry.byUserId,
                  byRole: entry.byRole,
                  historyId: entry.historyId,
                  chainGap: entry.chainGap,
              })),
              stageDurations: computeStageDurations(stateHistory),
          };
}

const stored = async (taskId: ObjectId) =>
    storedView(await db.collection("reviewtasks").findOne({ _id: taskId }));

/** Every task as stored: key order and BSON types count, unlike toEqual. */
const bytes = async () =>
    (await db.collection("reviewtasks").find().sort({ _id: 1 }).toArray()).map(
        (task) => BSON.EJSON.stringify(task, { relaxed: false })
    );

const steps = (view: Awaited<ReturnType<typeof stored>>) =>
    view?.stateHistory.map(
        (entry: Document) =>
            `${entry.from}>${entry.to}${entry.chainGap ? " (gap)" : ""}`
    );

describe("backfill migration", () => {
    const task = (name: string) => ({
        _id: new ObjectId(),
        data_hash: name.padEnd(32, "0"),
        reportModel: "Fact-checking",
        reviewTaskType: "Claim",
        nameSpace: "main",
        target: new ObjectId(),
        machine: {
            value: "published",
            context: {
                reviewData: { usersId: [WRITER], summary: `summary ${name}` },
                review: { isPartialReview: false },
            },
        },
        createdAt: at(0),
        updatedAt: at(1000),
        __v: 0,
    });

    const row = (
        taskId: ObjectId,
        hours: number,
        before: unknown,
        after: unknown,
        overrides: Document = {}
    ) => {
        const reviewData = {
            usersId: [WRITER],
            crossCheckerId: CHECKER,
            reviewerId: REVIEWER,
            // The bulk of a real row, which the projection leaves out
            report: "x".repeat(2000),
        };
        return {
            _id: new ObjectId(),
            targetId: taskId,
            targetModel: "ReviewTask",
            // What recordHistory writes for a plain-string state
            type: typeof after === "string" ? "published" : "assigned",
            user: WRITER,
            date: at(hours),
            details: {
                after: { ...reviewData, value: after },
                before:
                    before === null ? null : { ...reviewData, value: before },
            },
            ...overrides,
        };
    };

    const full = task("full");
    const legacy = task("legacy");
    const gapped = task("gapped");
    const midLife = task("midlife");
    const noHistory = task("nohistory");
    const tasks = [full, legacy, gapped, midLife, noHistory];

    const snapshot = () =>
        db.collection("reviewtasks").find().sort({ _id: 1 }).toArray();
    const withoutFields = (docs: Document[]) =>
        docs.map(({ stateHistory, stageDurations, ...rest }) => rest);

    let seeded: Document[];
    let log: ReturnType<typeof vi.spyOn>;

    beforeAll(async () => {
        await db.collection("reviewtasks").insertMany(tasks);
        await db.collection("histories").insertMany([
            row(full._id, 0, null, UNDRAFT, { user: ADMIN }),
            row(full._id, 2, UNDRAFT, DRAFT, { type: "draft" }),
            row(full._id, 6, DRAFT, "reported"),
            row(full._id, 7, "reported", "cross-checking"),
            row(full._id, 31, "cross-checking", "addCommentCrossChecking", {
                user: CHECKER,
            }),
            row(full._id, 32, "addCommentCrossChecking", "reported"),
            row(full._id, 34, "reported", "submitted"),
            row(full._id, 100, "submitted", "published", { user: REVIEWER }),
            // A value no code path writes: skipped, never thrown on
            row(full._id, 101, "published", { a: "b", c: "d" }),
            // Another model's row is not the task's
            row(new ObjectId(), 0, null, "published", { targetModel: "Claim" }),

            // Before 2024-06-18 the rows said ClaimReviewTask; older rows
            // keep a hex-string user, a deleted account leaves null
            ...[
                row(legacy._id, 0, null, UNDRAFT, {
                    user: WRITER.toHexString(),
                }),
                row(legacy._id, 5, UNDRAFT, "reported", { user: null }),
                row(legacy._id, 9, "reported", "published"),
            ].map((legacyRow) => ({
                ...legacyRow,
                targetModel: "ClaimReviewTask",
            })),

            row(gapped._id, 0, null, UNDRAFT),
            // reported, selectReviewer and submitted were never recorded
            row(gapped._id, 50, "submitted", "published", { user: REVIEWER }),

            // Queued without a creation row, then taken 3 hours later
            row(midLife._id, 3, "unassigned", UNDRAFT),
        ]);
        seeded = await snapshot();
        log = vi.spyOn(console, "log").mockImplementation(() => undefined);
        await up(db);
    });

    afterAll(async () => {
        log.mockRestore();
        await db.collection("reviewtasks").deleteMany({});
        await db.collection("histories").deleteMany({});
    });

    it("stores what the library derives from each task's rows", async () => {
        for (const { _id } of [full, legacy, gapped, midLife]) {
            expect(await stored(_id)).toEqual(await libraryView(_id));
        }
        expect(steps(await stored(full._id))).toEqual([
            "null>assigned",
            "assigned>reported",
            "reported>cross-checking",
            "cross-checking>addCommentCrossChecking",
            "addCommentCrossChecking>reported",
            "reported>submitted",
            "submitted>published",
        ]);
        expect((await stored(full._id))!.stageDurations).toEqual({
            dwellMs: {
                assigned: 6 * HOUR,
                reported: 1 * HOUR + 2 * HOUR,
                "cross-checking": 24 * HOUR,
                addCommentCrossChecking: 1 * HOUR,
                submitted: 66 * HOUR,
            },
            entries: {
                assigned: 1,
                reported: 2,
                "cross-checking": 1,
                addCommentCrossChecking: 1,
                submitted: 1,
                published: 1,
            },
            firstEnteredAtMs: {
                assigned: T0,
                reported: T0 + 6 * HOUR,
                "cross-checking": T0 + 7 * HOUR,
                addCommentCrossChecking: T0 + 31 * HOUR,
                submitted: T0 + 34 * HOUR,
                published: T0 + 100 * HOUR,
            },
            unattributedMs: 0,
        });
    });

    it("stores typed entries: who, in which role, from which row", async () => {
        const task = await db
            .collection("reviewtasks")
            .findOne({ _id: full._id });
        const [created, , , crossChecked] = task!.stateHistory;

        expect(Object.keys(created)).toEqual([
            "from",
            "to",
            "at",
            "byUserId",
            "byRole",
            "historyId",
            "chainGap",
        ]);
        expect(created.at).toEqual(at(0));
        expect(created.byUserId).toEqual(ADMIN);
        expect(created.byRole).toBe("other");
        expect(created.historyId).toBeInstanceOf(ObjectId);
        expect(crossChecked.byUserId).toEqual(CHECKER);
        expect(crossChecked.byRole).toBe("crossChecker");
    });

    it("reads rows of both targetModel values, and users of any stored shape", async () => {
        const view = await stored(legacy._id);

        expect(steps(view)).toEqual([
            "null>assigned",
            "assigned>reported",
            "reported>published",
        ]);
        expect(
            view!.stateHistory.map((entry: Document) => entry.byUserId)
        ).toEqual([WRITER.toHexString(), null, WRITER.toHexString()]);
    });

    it("stores a chain with a missing step as the rows say, flagged, with the time unattributed", async () => {
        const view = await stored(gapped._id);

        expect(steps(view)).toEqual([
            "null>assigned",
            "submitted>published (gap)",
        ]);
        expect(view!.stageDurations).toMatchObject({
            dwellMs: {},
            unattributedMs: 50 * HOUR,
        });
    });

    it("reads the first state of a task without a creation row from its first row", async () => {
        const view = await stored(midLife._id);

        expect(view!.stateHistory[0]).toEqual({
            from: null,
            to: "unassigned",
            at: at(0).getTime(),
            byUserId: null,
            byRole: null,
            historyId: null,
            chainGap: false,
        });
        expect(view!.stageDurations.dwellMs).toEqual({
            unassigned: 3 * HOUR,
        });
    });

    it("leaves a task without history unset", async () => {
        const task = await db
            .collection("reviewtasks")
            .findOne({ _id: noHistory._id });

        expect(task).not.toHaveProperty("stateHistory");
        expect(task).not.toHaveProperty("stageDurations");
    });

    it("touches no other field, and not updatedAt", async () => {
        expect(withoutFields(await snapshot())).toEqual(seeded);
        expect(log).toHaveBeenLastCalledWith(
            expect.stringContaining(
                "written on 4 task(s), unchanged on 0; 1 without history left unset; 1 with a missing step"
            )
        );
    });

    it("indexes histories by target", async () => {
        const indexes = await db.collection("histories").indexes();

        expect(indexes.map((index) => index.key)).toContainEqual({
            targetId: 1,
        });
    });

    it("changes nothing when run again", async () => {
        const before = await bytes();

        await up(db);

        expect(await bytes()).toEqual(before);
        expect(log).toHaveBeenLastCalledWith(
            expect.stringContaining("written on 0 task(s), unchanged on 4;")
        );
    });

    it("does not replace a longer stored history: a transition landed after the rows were read", async () => {
        const before = await bytes();
        const last = await db
            .collection("histories")
            .findOneAndDelete({ targetId: full._id, date: at(100) });

        await up(db);

        expect(await bytes()).toEqual(before);
        await db.collection("histories").insertOne(last!);
    });

    it("down unsets the two fields and nothing else", async () => {
        await down(db);

        expect(await snapshot()).toEqual(seeded);
    });
});

describe("live transitions", () => {
    const req: { user: Document } = { user: {} };
    const actAs = (id: ObjectId) => {
        req.user = { _id: id.toHexString(), role: { main: "admin" } };
    };
    const stateEvents = {
        getStateEventParams: () => ({}),
        createStateEvent: async () => undefined,
    };
    const hashes = (function* () {
        for (let n = 1; ; n++) {
            yield n.toString(16).padStart(32, "0");
        }
    })();

    let ReviewTaskModel: Model<any>;
    let HistoryModel: Model<any>;
    let stageHistory: MongoReviewTaskStageHistoryService;
    let queue: MongoReviewTaskQueueService;
    let web: MongoReviewTaskService;

    beforeAll(() => {
        ReviewTaskModel = connection.model(ReviewTask.name, ReviewTaskSchema);
        HistoryModel = connection.model(History.name, HistorySchema);
        connection.model(Comment.name, CommentSchema);
        connection.model(User.name, UserSchema);
        stageHistory = new MongoReviewTaskStageHistoryService(
            ReviewTaskModel,
            HistoryModel
        );
        const effects = new ReviewTaskEffectsService(
            req as any,
            { create: async () => ({}) } as any,
            { create: async (report: unknown) => report } as any,
            new MongoHistoryService(HistoryModel),
            stateEvents as any,
            stageHistory
        );
        queue = new MongoReviewTaskQueueService(ReviewTaskModel, effects);
        web = new MongoReviewTaskService(
            req as any,
            ReviewTaskModel,
            effects,
            {} as any,
            {} as any,
            {} as any,
            {} as any,
            { isEnableClassificationMethodology: () => false } as any
        );
    });

    const newTask = (value: unknown, reviewData: Document = {}) => ({
        data_hash: hashes.next().value as string,
        reportModel: "Fact-checking",
        reviewTaskType: "Claim",
        nameSpace: "main",
        target: new ObjectId().toHexString(),
        machine: {
            value,
            context: {
                reviewData: { usersId: [WRITER.toHexString()], ...reviewData },
                review: { personality: "", isPartialReview: false },
            },
        } as any,
    });

    // Ids that go through mongoose are mongoose's own ObjectId class
    const oid = (id: ObjectId) => new Types.ObjectId(id.toHexString());
    const move = (_id: unknown, from: string, to: unknown, set = {}) =>
        queue.transitionAtomically(
            {
                _id,
                ...(from === "assigned"
                    ? { "machine.value.assigned": { $exists: true } }
                    : { "machine.value": from }),
            },
            { $set: { "machine.value": to, ...set } }
        );

    it("the work queue (MCP) path stores what the library derives from the rows it wrote", async () => {
        actAs(WRITER);
        const task = (await queue.createAssigned(newTask(UNDRAFT) as any))!;
        const id = new ObjectId(task._id.toHexString());
        expect(steps(await stored(id))).toEqual(["null>assigned"]);
        expect(await stored(id)).toEqual(await libraryView(id));

        await move(task._id, "assigned", "reported");
        await move(task._id, "reported", "cross-checking", {
            "machine.context.reviewData.crossCheckerId": oid(CHECKER),
        });
        actAs(CHECKER);
        await move(task._id, "cross-checking", "addCommentCrossChecking");
        actAs(WRITER);
        await move(task._id, "addCommentCrossChecking", "reported");
        await move(task._id, "reported", "submitted", {
            "machine.context.reviewData.reviewerId": oid(REVIEWER),
        });
        actAs(REVIEWER);
        await queue.publishSubmitted(task._id.toHexString());

        const view = await stored(id);
        expect(view).toEqual(await libraryView(id));
        expect(steps(view)).toEqual([
            "null>assigned",
            "assigned>reported",
            "reported>cross-checking",
            "cross-checking>addCommentCrossChecking",
            "addCommentCrossChecking>reported",
            "reported>submitted",
            "submitted>published",
        ]);
        expect(
            view!.stateHistory.map((entry: Document) => entry.byRole)
        ).toEqual([
            "assignee",
            "assignee",
            "assignee",
            "crossChecker",
            "assignee",
            "assignee",
            "reviewer",
        ]);
        expect(view!.stateHistory[6].byUserId).toBe(REVIEWER.toHexString());
    });

    it("a task queued without a history row gets its first state when it is taken", async () => {
        const queued = newTask("unassigned", { usersId: [] });
        await queue.enqueueUnassigned(queued as any);
        const { _id } = (await ReviewTaskModel.findOne({
            data_hash: queued.data_hash,
        }).lean())!;
        const id = new ObjectId(String(_id));
        expect(await stored(id)).toBeNull();

        actAs(WRITER);
        await move(_id, "unassigned", UNDRAFT, {
            "machine.context.reviewData.usersId": [oid(WRITER)],
        });

        const view = await stored(id);
        expect(view).toEqual(await libraryView(id));
        expect(steps(view)).toEqual(["null>unassigned", "unassigned>assigned"]);
        expect(view!.stateHistory[0].historyId).toBeNull();
    });

    it("the web path stores the same, on create and on each save", async () => {
        actAs(WRITER);
        const body = newTask(UNDRAFT);
        const created: any = await web.create({ ...body, recaptcha: "" });
        const id = new ObjectId(String(created._id));
        // create() and update() record the history without awaiting it
        await vi.waitFor(
            async () =>
                expect(steps(await stored(id))).toEqual(["null>assigned"]),
            { timeout: 5000 }
        );

        body.machine.value = DRAFT;
        await web.create({ ...body, recaptcha: "" });
        body.machine.value = "reported";
        await web.create({ ...body, recaptcha: "" });

        await vi.waitFor(
            async () =>
                expect(steps(await stored(id))).toEqual([
                    "null>assigned",
                    "assigned>reported",
                ]),
            { timeout: 5000 }
        );
        expect(await stored(id)).toEqual(await libraryView(id));
    });

    it("writes the bytes the backfill writes, and is not an edit of the task", async () => {
        // As the transitions above left the three tasks, `updatedAt` included
        const live = await bytes();
        const log = vi
            .spyOn(console, "log")
            .mockImplementation(() => undefined);

        await up(db);
        expect(log).toHaveBeenLastCalledWith(
            expect.stringContaining("written on 0 task(s), unchanged on 3;")
        );
        expect(await bytes()).toEqual(live);

        await down(db);
        expect(await bytes()).not.toEqual(live);
        const tasks = await db.collection("reviewtasks").find().toArray();
        for (const { _id } of tasks) {
            await stageHistory.refresh(_id.toHexString());
        }
        expect(await bytes()).toEqual(live);
        log.mockRestore();
    });

    it("keeps the longer history when a run that read fewer rows writes last", async () => {
        const before = await bytes();
        const task = await db
            .collection("reviewtasks")
            .findOne({ "machine.value": "published" });
        const last = await db
            .collection("histories")
            .findOneAndDelete({ targetId: task!._id }, { sort: { date: -1 } });

        await stageHistory.refresh(task!._id.toHexString());

        expect(await bytes()).toEqual(before);
        await db.collection("histories").insertOne(last!);
    });

    it("returns neither field from a read that does not ask for them", async () => {
        const task = await ReviewTaskModel.findOne({
            "machine.value": "published",
        });
        const asked = await ReviewTaskModel.findById(task._id).select(
            "+stateHistory +stageDurations"
        );

        expect(task.toObject()).not.toHaveProperty("stateHistory");
        expect(task.toObject()).not.toHaveProperty("stageDurations");
        expect(task.toJSON()).not.toHaveProperty("stateHistory");
        expect(asked.stateHistory).toHaveLength(7);
        expect(asked.stageDurations.entries.published).toBe(1);
    });

    it("forgets a deleted account's transitions, as its history rows do", async () => {
        const task = (await db
            .collection("reviewtasks")
            .findOne({ "machine.value": "published" }))!;
        const { updatedAt } = task;

        await new MongoHistoryService(HistoryModel).scrubUserReferences(
            WRITER.toHexString()
        );
        await stageHistory.scrubUser(WRITER.toHexString());

        const view = await stored(task._id);
        expect(view).toEqual(await libraryView(task._id));
        expect(
            view!.stateHistory.map((entry: Document) => entry.byUserId)
        ).toEqual([
            null,
            null,
            null,
            CHECKER.toHexString(),
            null,
            null,
            REVIEWER.toHexString(),
        ]);
        expect(
            (await db.collection("reviewtasks").findOne({ _id: task._id }))!
                .updatedAt
        ).toEqual(updatedAt);
    });
});
