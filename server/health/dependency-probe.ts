import { Logger } from "@nestjs/common";
import { toError } from "../util/error-handling";

interface DependencyProbeOptions {
    name: string;
    timeoutMs: number;
    /** How long an answer is reused before the dependency is asked again. */
    cacheMs: number;
    /** Resolves when the dependency works, rejects when it does not. */
    ping: () => Promise<unknown>;
}

/**
 * Asks one dependency whether it works, with a hard deadline. The readiness
 * endpoint is public and not throttled, so concurrent callers share one ping
 * and its answer is reused for `cacheMs`: a flood of requests cannot become a
 * flood of pings.
 */
export class DependencyProbe {
    private readonly logger = new Logger(DependencyProbe.name);
    private pending?: Promise<boolean>;
    private last?: { isUp: boolean; expiresAt: number };

    constructor(private readonly options: DependencyProbeOptions) {}

    async isUp(): Promise<boolean> {
        if (this.last && Date.now() < this.last.expiresAt) {
            return this.last.isUp;
        }
        this.pending ??= this.run().finally(() => {
            this.pending = undefined;
        });
        return this.pending;
    }

    private async run(): Promise<boolean> {
        const { name, cacheMs } = this.options;
        const wasUp = this.last?.isUp ?? true;
        let isUp = true;
        try {
            await this.pingWithDeadline();
        } catch (error) {
            isUp = false;
            // Only the log gets the reason, and only when the state changes.
            if (wasUp) {
                this.logger.error(
                    `${name} health check failed: ${toError(error).message}`
                );
            }
        }
        if (isUp && !wasUp) {
            this.logger.log(`${name} health check recovered`);
        }
        this.last = { isUp, expiresAt: Date.now() + cacheMs };
        return isUp;
    }

    private async pingWithDeadline(): Promise<void> {
        const { ping, timeoutMs } = this.options;
        let timer: NodeJS.Timeout | undefined;
        const deadline = new Promise<never>((_resolve, reject) => {
            timer = setTimeout(
                () => reject(new Error(`no answer in ${timeoutMs} ms`)),
                timeoutMs
            );
        });
        try {
            await Promise.race([ping(), deadline]);
        } finally {
            clearTimeout(timer);
        }
    }
}
