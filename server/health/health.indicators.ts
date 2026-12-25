import { Inject, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
    HealthCheckError,
    HealthIndicator,
    HealthIndicatorResult,
} from "@nestjs/terminus";
import { DependencyProbe } from "./dependency-probe";

export const DATABASE_PING = Symbol("DATABASE_PING");

/** Both deadlines run in parallel and stay below the probe's timeoutSeconds. */
export const HEALTH_PING_TIMEOUT_MS = 2000;
export const DATABASE_CACHE_MS = 1000;
/** Longer than the database's: Ory is an external, rate-limited service. */
export const IDENTITY_CACHE_MS = 10000;

@Injectable()
export class DatabaseHealthIndicator extends HealthIndicator {
    private readonly probe: DependencyProbe;

    constructor(@Inject(DATABASE_PING) ping: () => Promise<unknown>) {
        super();
        this.probe = new DependencyProbe({
            name: "Database",
            timeoutMs: HEALTH_PING_TIMEOUT_MS,
            cacheMs: DATABASE_CACHE_MS,
            ping,
        });
    }

    async check(key: string): Promise<HealthIndicatorResult> {
        const isUp = await this.probe.isUp();
        const result = this.getStatus(key, isUp);
        if (!isUp) {
            throw new HealthCheckError("Database is down", result);
        }
        return result;
    }
}

/**
 * Reports whether Ory Kratos answers. It never throws, so terminus never
 * counts it as a failure: a Kratos outage hits every pod at once, and taking
 * them all out of the load balancer would turn "nobody can log in" into "the
 * site is down" for anonymous readers too.
 */
@Injectable()
export class IdentityHealthIndicator extends HealthIndicator {
    private readonly probe: DependencyProbe;

    constructor(private readonly configService: ConfigService) {
        super();
        this.probe = new DependencyProbe({
            name: "Identity server",
            timeoutMs: HEALTH_PING_TIMEOUT_MS,
            cacheMs: IDENTITY_CACHE_MS,
            ping: () => this.pingKratos(),
        });
    }

    async check(key: string): Promise<HealthIndicatorResult> {
        if (this.configService.get("authentication_type") !== "ory") {
            return {};
        }
        return this.getStatus(key, await this.probe.isUp());
    }

    private async pingKratos(): Promise<void> {
        const baseUrl = this.configService
            .get<string>("ory.url", "")
            .replace(/\/+$/, "");
        const response = await fetch(`${baseUrl}/health/ready`, {
            redirect: "manual",
            signal: AbortSignal.timeout(HEALTH_PING_TIMEOUT_MS),
        });
        await response.body?.cancel();
        // Same rule as SessionGuard: only a 5xx or no answer is an outage. A
        // 404 or 429 still proves that the server is reachable.
        if (response.status >= 500) {
            throw new Error(`answered ${response.status}`);
        }
    }
}
