import { createApiInstance } from "./apiFactory";
import { sessionExpiredManager } from "../components/SessionExpiredModal";
import { setSessionPresent } from "../utils/sessionPresence";

vi.mock("../components/SessionExpiredModal", () => ({
    sessionExpiredManager: { trigger: vi.fn() },
}));

const refused = (config: unknown) =>
    Promise.reject(
        Object.assign(new Error("401"), { config, response: { status: 401 } })
    );

const callRefusedRoute = () =>
    createApiInstance("/api/any").get("/", { adapter: refused as any });

describe("createApiInstance on a 401", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.stubGlobal("window", { location: { pathname: "/claim" } });
    });

    afterEach(() => {
        setSessionPresent(false);
        vi.unstubAllGlobals();
    });

    it("hands the error to the caller when the visitor has no session", async () => {
        await expect(callRefusedRoute()).rejects.toMatchObject({
            response: { status: 401 },
        });
        expect(sessionExpiredManager.trigger).not.toHaveBeenCalled();
    });

    it("opens the session-expired dialog when a session was present", async () => {
        setSessionPresent(true);
        void callRefusedRoute();

        await vi.waitFor(() =>
            expect(sessionExpiredManager.trigger).toHaveBeenCalledTimes(1)
        );
    });
});
