import { Controller, Get, Header } from "@nestjs/common";
import { SkipThrottle } from "@nestjs/throttler";
import { Public } from "../auth/decorators/auth.decorator";

/**
 * Answers "can this process serve HTTP?" and nothing else. It must never call
 * a dependency: Kubernetes restarts the pod when it fails, and a restart does
 * not repair a database or an identity server.
 */
@SkipThrottle()
@Controller("api/health")
export class LivenessController {
    // "" is the original probe path. Keep it for external monitors and for
    // manifests that still point to it.
    @Public()
    @Get(["", "live"])
    @Header("Cache-Control", "no-store")
    live() {
        return { status: "ok" };
    }
}
