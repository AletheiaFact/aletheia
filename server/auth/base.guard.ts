import {
    CanActivate,
    ExecutionContext,
    Injectable,
    UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { ConfigService } from "@nestjs/config";
import { Logger } from "@nestjs/common";
import { Configuration } from "@ory/client";

@Injectable()
export abstract class BaseGuard implements CanActivate {
    protected logger = new Logger(BaseGuard.name);
    protected oryConfig = new Configuration({
        basePath: this.configService.get<string>("ory.url"),
        accessToken: this.configService.get<string>("ory.access_token"),
    });

    constructor(
        protected configService: ConfigService,
        protected readonly reflector: Reflector
    ) {}

    // Implement this in child guards
    abstract canActivate(context: ExecutionContext): Promise<boolean> | boolean;

    /**
     * Utility to extract a bearer token from Authorization header.
     */
    protected extractBearerToken(authHeader?: string): string | null {
        if (!authHeader) return null;
        const matches = authHeader.match(/Bearer\s+(\S+)/);
        return matches?.[1] || null;
    }

    /** The path without its query, e.g. "/api/claim". */
    private pathOf(url: string): string {
        return url.split("?")[0];
    }

    /** True for "/api" and everything below it. */
    protected isApiUrl(url: string): boolean {
        const path = this.pathOf(url);
        return path === "/api" || path.startsWith("/api/");
    }

    /**
     * Paths open without a session whatever their route metadata says. Each
     * entry covers the path itself and the paths below it, not other paths
     * that begin with the same letters. API routes that need to be public use
     * @Public() instead.
     */
    protected isAllowedPublicUrl(url: string): boolean {
        const path = this.pathOf(url);
        return [
            "/login",
            "/unauthorized",
            "/_next",
            "/api/.ory",
            "/api/health",
            "/sign-up",
            "/api/user/register",
            "/signup-invite",
            // MCP OAuth discovery (server/mcp). Clients read both documents
            // anonymously, before login, so they must not redirect to /login.
            "/.well-known/oauth-protected-resource",
            "/.well-known/oauth-authorization-server",
        ].some((route) => path === route || path.startsWith(`${route}/`));
    }

    /**
     * Decides a request that has no accepted session. A public route goes
     * through. Otherwise an API request gets 401 and a page redirects.
     * `override_public_routes` closes the public pages, not the public API.
     */
    protected checkAndRedirect(
        request: any,
        response: any,
        isPublic: boolean,
        redirectPath: string
    ) {
        const isAllowedPublicUrl = this.isAllowedPublicUrl(request.url);

        if (this.isApiUrl(request.url)) {
            if (isPublic || isAllowedPublicUrl) return true;
            throw new UnauthorizedException();
        }

        const overridePublicRoutes =
            !isAllowedPublicUrl &&
            this.configService.get<string>("override_public_routes");

        if (isPublic && !overridePublicRoutes) {
            return true;
        }
        response.redirect(redirectPath);
        return false;
    }
}
