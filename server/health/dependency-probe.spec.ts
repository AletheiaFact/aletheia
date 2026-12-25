import { Logger } from "@nestjs/common";
import { DependencyProbe } from "./dependency-probe";

describe("DependencyProbe", () => {
    let errorSpy: ReturnType<typeof vi.spyOn>;
    let logSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
        vi.useFakeTimers();
        errorSpy = vi
            .spyOn(Logger.prototype, "error")
            .mockImplementation(() => undefined);
        logSpy = vi
            .spyOn(Logger.prototype, "log")
            .mockImplementation(() => undefined);
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    const build = (ping: () => Promise<unknown>) =>
        new DependencyProbe({
            name: "Database",
            timeoutMs: 2000,
            cacheMs: 1000,
            ping,
        });

    it("reports down when the ping does not answer before the deadline", async () => {
        const result = build(() => new Promise(() => undefined)).isUp();

        await vi.advanceTimersByTimeAsync(2000);

        await expect(result).resolves.toBe(false);
        expect(errorSpy).toHaveBeenCalledWith(
            "Database health check failed: no answer in 2000 ms"
        );
    });

    it("leaves no timer behind after a ping that answers", async () => {
        await build(async () => undefined).isUp();

        expect(vi.getTimerCount()).toBe(0);
    });

    it("shares one ping between concurrent callers and reuses it until it expires", async () => {
        const ping = vi.fn().mockResolvedValue(undefined);
        const probe = build(ping);

        await Promise.all([probe.isUp(), probe.isUp(), probe.isUp()]);
        await probe.isUp();
        expect(ping).toHaveBeenCalledTimes(1);

        vi.advanceTimersByTime(1000);
        await probe.isUp();
        expect(ping).toHaveBeenCalledTimes(2);
    });

    it("logs an outage once and its recovery once", async () => {
        const ping = vi.fn().mockRejectedValue(new Error("refused"));
        const probe = build(ping);

        for (let i = 0; i < 3; i++) {
            await expect(probe.isUp()).resolves.toBe(false);
            vi.advanceTimersByTime(1000);
        }
        ping.mockResolvedValue(undefined);
        for (let i = 0; i < 2; i++) {
            await expect(probe.isUp()).resolves.toBe(true);
            vi.advanceTimersByTime(1000);
        }

        expect(errorSpy).toHaveBeenCalledTimes(1);
        expect(logSpy).toHaveBeenCalledTimes(1);
    });
});
