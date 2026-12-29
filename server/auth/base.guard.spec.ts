import { UnauthorizedException } from "@nestjs/common";
import { BaseGuard } from "./base.guard";

class TestGuard extends BaseGuard {
    canActivate() {
        return true;
    }

    allowed(url: string) {
        return this.isAllowedPublicUrl(url);
    }

    redirect(request: any, response: any, isPublic: boolean) {
        return this.checkAndRedirect(request, response, isPublic, "/login");
    }
}

const makeGuard = (overridePublicRoutes?: string) =>
    new TestGuard(
        {
            get: vi.fn((key: string) =>
                key === "override_public_routes"
                    ? overridePublicRoutes
                    : undefined
            ),
        } as any,
        {} as any
    );

describe("BaseGuard public URL allowlist", () => {
    it("allows both MCP OAuth discovery documents", () => {
        const guard = makeGuard();
        expect(
            guard.allowed("/.well-known/oauth-protected-resource/api/mcp")
        ).toBe(true);
        expect(guard.allowed("/.well-known/oauth-authorization-server")).toBe(
            true
        );
    });

    it("does not allow other pages", () => {
        expect(makeGuard().allowed("/claim/abc/debate")).toBe(false);
    });

    it.each([
        "/api/.ory/sessions/whoami",
        "/api/health",
        "/api/user/register",
        "/login?return_to=%2F",
        "/_next/static/chunk.js",
    ])("allows %s", (url) => {
        expect(makeGuard().allowed(url)).toBe(true);
    });

    it.each([
        "/api/claim",
        "/api/claim/image",
        "/api/claim-revision/1",
        "/api/user/registered",
        "/api/healthcheck",
        "/api/.orychid",
    ])("does not allow %s", (url) => {
        expect(makeGuard().allowed(url)).toBe(false);
    });
});

describe("BaseGuard.checkAndRedirect on API routes", () => {
    const run = (url: string, isPublic: boolean, override?: string) => {
        const response = { redirect: vi.fn() };
        const decide = () =>
            makeGuard(override).redirect({ url }, response, isPublic);
        return { decide, redirect: response.redirect };
    };

    it.each(["/api/claim", "/api/claim/1?nameSpace=main", "/api"])(
        "refuses %s without a redirect",
        (url) => {
            const { decide, redirect } = run(url, false);
            expect(decide).toThrow(UnauthorizedException);
            expect(redirect).not.toHaveBeenCalled();
        }
    );

    it("serves a public API route", () => {
        expect(run("/api/claim", true).decide()).toBe(true);
    });

    it("serves a public API route when the override closes public pages", () => {
        expect(run("/api/claim", true, "true").decide()).toBe(true);
    });

    it("treats a page that only begins with /api as a page", () => {
        const { decide, redirect } = run("/apiary/claim", false);
        expect(decide()).toBe(false);
        expect(redirect).toHaveBeenCalledWith("/login");
    });
});

describe("BaseGuard.checkAndRedirect with override_public_routes", () => {
    const run = (url: string) => {
        const response = { redirect: vi.fn() };
        const result = makeGuard("true").redirect({ url }, response, true);
        return { result, redirect: response.redirect };
    };

    it("serves the authorization server metadata without a redirect", () => {
        const { result, redirect } = run(
            "/.well-known/oauth-authorization-server"
        );
        expect(result).toBe(true);
        expect(redirect).not.toHaveBeenCalled();
    });

    it("serves the protected resource metadata without a redirect", () => {
        const { result, redirect } = run(
            "/.well-known/oauth-protected-resource/api/mcp"
        );
        expect(result).toBe(true);
        expect(redirect).not.toHaveBeenCalled();
    });

    it("still redirects a public page that is not on the allowlist", () => {
        const { result, redirect } = run("/claim/abc/debate");
        expect(result).toBe(false);
        expect(redirect).toHaveBeenCalledWith("/login");
    });
});
