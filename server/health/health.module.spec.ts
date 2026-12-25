import { ConnectionStates } from "mongoose";
import { pingMongo } from "./health.module";

describe("pingMongo", () => {
    const connection = (readyState: number, command = vi.fn()) =>
        ({ readyState, db: { command } } as any);

    it("pings a connected database", async () => {
        const command = vi.fn().mockResolvedValue({ ok: 1 });

        await pingMongo(connection(ConnectionStates.connected, command));

        expect(command).toHaveBeenCalledWith({ ping: 1 });
    });

    it.each([ConnectionStates.disconnected, ConnectionStates.connecting])(
        "rejects at once in state %s, without waiting for the driver",
        async (state) => {
            const command = vi.fn();

            await expect(pingMongo(connection(state, command))).rejects.toThrow(
                "not connected"
            );
            expect(command).not.toHaveBeenCalled();
        }
    );
});
