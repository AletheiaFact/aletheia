import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import { HealthCheckResult, HealthCheckService } from "@nestjs/terminus";
import {
    DatabaseHealthIndicator,
    IdentityHealthIndicator,
} from "./health.indicators";

type DependencyStatus = "up" | "down";

/**
 * The whole public response. The endpoint is reachable from the internet, so
 * it carries no error text, host or version; the log has the reason.
 */
export interface ReadinessReport {
    /**
     * - `ok`: every dependency works.
     * - `degraded`: the pod serves traffic, but nobody can log in.
     * - `error`: the pod cannot serve traffic (HTTP 503).
     */
    status: "ok" | "degraded" | "error";
    checks: { database?: DependencyStatus; identity?: DependencyStatus };
}

@Injectable()
export class ReadinessService {
    constructor(
        private readonly health: HealthCheckService,
        private readonly database: DatabaseHealthIndicator,
        private readonly identity: IdentityHealthIndicator
    ) {}

    async check(): Promise<ReadinessReport> {
        const { status, details } = await this.runChecks();
        const checks: ReadinessReport["checks"] = {
            database: details.database?.status,
            identity: details.identity?.status,
        };

        if (status !== "ok") {
            return { status: "error", checks };
        }
        return {
            status: checks.identity === "down" ? "degraded" : "ok",
            checks,
        };
    }

    /** Terminus reports a failed check by throwing the result in a 503. */
    private async runChecks(): Promise<HealthCheckResult> {
        try {
            return await this.health.check([
                () => this.database.check("database"),
                () => this.identity.check("identity"),
            ]);
        } catch (error) {
            if (error instanceof ServiceUnavailableException) {
                return error.getResponse() as HealthCheckResult;
            }
            throw error;
        }
    }
}
