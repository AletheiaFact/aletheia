import mongoose, { Connection, Types } from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { PublicContentService } from "./public-content.service";

const id = () => new Types.ObjectId();

/** A public review of a sentence; each test breaks one condition. */
function fixture() {
    const personality = {
        _id: id(),
        name: "Ana Lúcia",
        slug: "ana-lucia-2",
        description: "Deputada",
        isHidden: false,
        isDeleted: false,
    };
    const revision = {
        _id: id(),
        title: "Discurso na câmara",
        contentModel: "Speech",
        date: new Date("2026-01-01"),
    };
    const claim = {
        _id: id(),
        slug: "discurso-na-camara",
        personalities: [personality._id],
        latestRevision: revision._id,
        nameSpace: "main",
        isHidden: false,
        isDeleted: false,
    };
    const sentence = {
        _id: id(),
        data_hash: "a".repeat(32),
        content: "A inflação caiu pela metade.",
    } as Record<string, any>;
    const report = {
        _id: id(),
        data_hash: sentence.data_hash,
        classification: "false",
        summary: "Não caiu.",
    } as Record<string, any>;
    const review = {
        _id: id(),
        personality: personality._id,
        target: claim._id,
        targetModel: "Claim",
        data_hash: sentence.data_hash,
        report: report._id,
        date: new Date("2026-02-01"),
        isPublished: true,
        isHidden: false,
        isDeleted: false,
        nameSpace: "main",
    } as Record<string, any>;
    return { personality, revision, claim, sentence, report, review };
}

type Fixture = ReturnType<typeof fixture>;

describe("PublicContentService", () => {
    let server: MongoMemoryServer;
    let connection: Connection;
    let service: PublicContentService;
    let queries = 0;

    beforeAll(async () => {
        server = await MongoMemoryServer.create();
        connection = await mongoose
            .createConnection(server.getUri("public"), {
                monitorCommands: true,
            })
            .asPromise();
        connection.getClient().on("commandStarted", () => queries++);
        service = new PublicContentService(connection);
    });

    afterAll(async () => {
        await connection?.close();
        await server?.stop();
    });

    beforeEach(() => connection.dropDatabase());

    const save = async ({
        personality,
        revision,
        claim,
        sentence,
        report,
        review,
    }: Fixture) => {
        const db = connection;
        await Promise.all([
            db.collection("personalities").insertOne(personality),
            db.collection("claimrevisions").insertOne(revision),
            db.collection("claims").insertOne(claim),
            db.collection("sentences").insertOne(sentence),
            db.collection("reports").insertOne(report),
            db.collection("claimreviews").insertOne(review),
        ]);
    };

    it("returns a public review with its stored slugs in the path", async () => {
        await save(fixture());
        const [review] = await service.listReviews();
        expect(review).toMatchObject({
            kind: "claim",
            path: `/personality/ana-lucia-2/claim/discurso-na-camara/sentence/${"a".repeat(
                32
            )}`,
            text: "A inflação caiu pela metade.",
            classification: "false",
            claim: {
                title: "Discurso na câmara",
                personality: { name: "Ana Lúcia" },
            },
        });
    });

    it.each<[string, (data: Fixture) => void]>([
        ["unpublished", ({ review }) => (review.isPublished = false)],
        ["hidden", ({ review }) => (review.isHidden = true)],
        ["deleted", ({ review }) => (review.isDeleted = true)],
        ["in another namespace", ({ review }) => (review.nameSpace = "x")],
        [
            "of a claim in another namespace",
            ({ claim }) => (claim.nameSpace = "x"),
        ],
        ["of a hidden claim", ({ claim }) => (claim.isHidden = true)],
        ["of a deleted claim", ({ claim }) => (claim.isDeleted = true)],
        [
            "of a hidden personality",
            ({ personality }) => (personality.isHidden = true),
        ],
        [
            "of a personality the claim does not list",
            ({ review }) => (review.personality = id()),
        ],
        ["of a draft sentence", ({ sentence }) => (sentence.isDraft = true)],
        [
            "of a sentence that is gone",
            ({ sentence }) => (sentence.data_hash = "b".repeat(32)),
        ],
        ["without a report", ({ review }) => (review.report = id())],
        [
            "with an unknown classification",
            ({ report }) => (report.classification = "toString"),
        ],
        [
            "of a verification request",
            ({ review }) => (review.targetModel = "VerificationRequest"),
        ],
    ])("leaves out a review %s", async (_case, change) => {
        const data = fixture();
        change(data);
        await save(data);
        expect(await service.listReviews()).toEqual([]);
        expect(
            await service.getReview({ id: String(data.review._id) })
        ).toBeNull();
    });

    it("uses the claim's personality when the review has none", async () => {
        const data = fixture();
        delete data.review.personality;
        await save(data);
        const [review] = await service.listReviews();
        expect(review.path).toContain("/personality/ana-lucia-2/");
    });

    it("builds the image path from the claim id when nobody is quoted", async () => {
        const data = fixture();
        data.claim.personalities = [];
        delete data.review.personality;
        data.revision.contentModel = "Image";
        await save(data);
        await connection
            .collection("images")
            .insertOne({ data_hash: data.review.data_hash });
        const [review] = await service.listReviews();
        expect(review.path).toBe(
            `/claim/${data.claim._id}/image/${data.review.data_hash}`
        );
        expect(review.text).toBe("Discurso na câmara");
    });

    it("lists source reviews of the main namespace, old sources included", async () => {
        const db = connection;
        const report = { _id: id(), classification: "misleading" };
        await db.collection("reports").insertOne(report);
        for (const [hash, nameSpace] of [
            ["old", undefined],
            ["main", "main"],
            ["private", "x"],
        ] as const) {
            await db.collection("sources").insertOne({
                data_hash: hash,
                href: `https://example.org/${hash}`,
                ...(nameSpace && { nameSpace }),
            });
            await db.collection("claimreviews").insertOne({
                targetModel: "Source",
                data_hash: hash,
                report: report._id,
                isPublished: true,
                nameSpace: "main",
                date: new Date(),
            });
        }
        const reviews = await service.listReviews();
        expect(reviews.map(({ path }) => path).sort()).toEqual([
            "/source/main",
            "/source/old",
        ]);
    });

    it("fills the limit with public reviews, newest first", async () => {
        for (let day = 1; day <= 6; day++) {
            const data = fixture();
            data.review.date = new Date(2026, 1, day);
            data.sentence.data_hash = data.review.data_hash = String(day);
            data.claim.isHidden = day === 6;
            await save(data);
        }
        const reviews = await service.listReviews({ limit: 2 });
        expect(reviews.map(({ dataHash }) => dataHash)).toEqual(["5", "4"]);
    });

    it("runs the same number of queries for 1 and for 30 reviews", async () => {
        const count = async () => {
            queries = 0;
            await service.listReviews();
            return queries;
        };
        await save(fixture());
        const one = await count();
        for (let i = 0; i < 29; i++) {
            await save(fixture());
        }
        expect(await count()).toBe(one);
        expect(await service.listReviews()).toHaveLength(30);
    });

    it("answers null for an id that is not an ObjectId", async () => {
        expect(await service.getReview({ id: "../etc" })).toBeNull();
    });
});
