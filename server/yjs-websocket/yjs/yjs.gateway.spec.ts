import axios from "axios";
import { createServer, Server } from "http";
import { AddressInfo } from "net";
import { WebSocket, WebSocketServer } from "ws";
import { YjsGateway } from "./yjs.gateway";

const HASH = "a".repeat(32);
const API_URL = "http://api.test";

describe("YjsGateway", () => {
    let http: Server;
    let address: string;
    const config = { get: vi.fn((): string | undefined => API_URL) };

    beforeAll(async () => {
        const gateway = new YjsGateway(config as any);
        http = createServer();
        new WebSocketServer({ server: http }).on(
            "connection",
            (socket, req) => {
                void gateway.handleConnection(socket, req as any);
            }
        );
        await new Promise<void>((done) => http.listen(0, "127.0.0.1", done));
        address = `ws://127.0.0.1:${(http.address() as AddressInfo).port}`;
    });
    afterAll(() => http.close());
    afterEach(() => vi.restoreAllMocks());

    const access = (answer: () => Promise<unknown>) =>
        vi.spyOn(axios, "get").mockImplementation(answer as any);

    /** Sends the first step of the sync at once; the server's messages count. */
    const connect = (hash: string, cookie?: string) =>
        new Promise<{ messages: number; code?: number }>((done) => {
            const socket = new WebSocket(`${address}/?claimTask=${hash}`, {
                headers: cookie ? { cookie } : {},
            });
            let messages = 0;
            // Sync, step 1, with the state of an empty document
            socket.on("open", () => socket.send(Uint8Array.of(0, 0, 1, 0)));
            socket.on("message", () => {
                messages += 1;
                // The server's own first step and its answer to ours
                if (messages === 2) {
                    done({ messages });
                    socket.close();
                }
            });
            socket.on("close", (code) => done({ messages, code }));
        });

    it("opens the document for a session with access to the task", async () => {
        const get = access(
            () =>
                new Promise((answer) =>
                    setTimeout(() => answer({ data: { allowed: true } }), 50)
                )
        );
        expect(await connect(HASH, "session=1")).toEqual({ messages: 2 });
        expect(get).toHaveBeenCalledWith(
            `${API_URL}/api/reviewtask/edit-access/${HASH}`,
            expect.objectContaining({ headers: { cookie: "session=1" } })
        );
    });

    it("closes the connection when the task is not open to the session", async () => {
        access(() => Promise.reject(new Error("403")));
        expect(await connect(HASH, "session=1")).toEqual({
            messages: 0,
            code: 1008,
        });
    });

    it("closes the connection without a session or a document id", async () => {
        const get = access(() => Promise.resolve({ data: { allowed: true } }));
        const closed = { messages: 0, code: 1008 };
        expect(await connect(HASH)).toEqual(closed);
        expect(await connect("notes", "session=1")).toEqual(closed);
        expect(get).not.toHaveBeenCalled();
    });

    it("closes the connection when no application is configured", async () => {
        config.get.mockReturnValueOnce(undefined);
        const get = access(() => Promise.resolve({ data: { allowed: true } }));
        expect((await connect(HASH, "session=1")).code).toBe(1008);
        expect(get).not.toHaveBeenCalled();
    });
});
