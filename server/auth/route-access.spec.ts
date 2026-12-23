import {
    GUARDS_METADATA,
    METHOD_METADATA,
    PATH_METADATA,
} from "@nestjs/common/constants";
import { RequestMethod } from "@nestjs/common";
import { readFileSync } from "fs";
import fg from "fast-glob";
import path from "path";
import { CHECK_ABILITY } from "./ability/ability.decorator";
import { AbilitiesGuard } from "./ability/abilities.guard";
import { M2MOrAbilitiesGuard } from "./decorators/m2m-or-abilities.decorator";

/**
 * API routes that any logged-in user or machine client may call. A route that
 * visitors need carries @Public(), a route for a role carries a role decorator
 * such as @FactCheckerOnly(), and every other API route is named here. Add a
 * route to this list only when each registered account may use it.
 */
const LOGIN_ONLY_ROUTES = [
    "GET /:namespace?/api/badge",
    "GET /:namespace?/api/reviewtask",
    "GET /:namespace?/api/reviewtask-methodology",
    "GET /:namespace?/api/reviewtask/:id",
    "GET /:namespace?/api/reviewtask/edit-access/:data_hash",
    "GET /:namespace?/api/reviewtask/editor-content/:data_hash",
    "GET /:namespace?/api/source/:id",
    "GET /:namespace?/api/user",
    "GET /:namespace?/api/user/:id",
    "GET /:namespace?/api/user/ory/:id",
    "GET /:namespace?/api/verification-request/:id",
    "GET /:namespace?/api/verification-request/search",
    "GET /api/history/:targetModel/:targetId",
    "GET /api/notification/token/:subscriberId",
    "GET /api/speech/:id",
    "GET /api/stats/home",
    "POST /:namespace?/api/claim",
    "POST /:namespace?/api/claim/debate",
    "POST /:namespace?/api/claim/image",
    "POST /:namespace?/api/claim/unattributed",
    "POST /:namespace?/api/personality",
    "POST /:namespace?/api/source",
    "POST /:namespace?/api/verification-request",
    "POST /api/ai-fact-checking",
    "POST /api/image",
    "POST /api/notification",
    "POST /api/topic-subscription",
    "POST /api/topic-subscription/:key/subscribers",
    "POST /api/topics",
    "PUT /:namespace?/api/claim/:id",
    "PUT /:namespace?/api/claim/debate/:debateId",
    "PUT /:namespace?/api/personality/:id",
    "PUT /:namespace?/api/user/password-change",
    "PUT /:namespace?/api/verification-request/:data_hash/topics",
    "PUT /:namespace?/api/verification-request/:verificationRequestId/group",
    "PUT /api/editor/:reference",
    "PUT /api/image/:data_hash",
    "PUT /api/sentence/:data_hash",
    "DELETE /:namespace?/api/me",
];

/**
 * Routes whose service decides per record who may go on, because it depends
 * on the role in the record's name space or on the people assigned to it.
 */
const CHECKED_PER_RECORD_ROUTES = [
    "POST /:namespace?/api/reviewtask",
    "PUT /:namespace?/api/reviewtask/:data_hash",
    "PUT /:namespace?/api/reviewtask/add-comment/:data_hash",
    "PUT /:namespace?/api/reviewtask/delete-comment/:data_hash",
    "PUT /:namespace?/api/reviewtask/save-draft/:data_hash",
];

const DECLARED_ROUTES = [...LOGIN_ONLY_ROUTES, ...CHECKED_PER_RECORD_ROUTES];

type Route = { name: string; handler: Function; source: string };

const asList = (value: string | string[]) =>
    Array.isArray(value) ? value : [value];

const joinPath = (...parts: string[]) =>
    "/" +
    parts
        .flatMap((part) => part.split("/"))
        .filter(Boolean)
        .join("/");

/** Every route of every class with @Controller() under server/. */
async function collectRoutes(): Promise<Route[]> {
    const files = (
        await fg("server/**/*.ts", {
            ignore: ["**/dist/**", "**/*.spec.ts", "server/tests/**"],
        })
    ).filter((file) => /@Controller\(/.test(readFileSync(file, "utf8")));
    const routes: Route[] = [];

    for (const file of files) {
        const moduleExports = await import(path.resolve(file));

        for (const controller of new Set<any>(Object.values(moduleExports))) {
            const base =
                typeof controller === "function" &&
                Reflect.getMetadata(PATH_METADATA, controller);
            if (base === false || base === undefined) continue;

            for (const key of Object.getOwnPropertyNames(
                controller.prototype
            )) {
                const handler = controller.prototype[key];
                const method = Reflect.getMetadata(METHOD_METADATA, handler);
                if (method === undefined) continue;

                for (const prefix of asList(base)) {
                    for (const route of asList(
                        Reflect.getMetadata(PATH_METADATA, handler)
                    )) {
                        routes.push({
                            name: `${RequestMethod[method]} ${joinPath(
                                prefix,
                                route
                            )}`,
                            handler,
                            source: `${controller.name}.${key} (${file})`,
                        });
                    }
                }
            }
        }
    }
    return routes;
}

const isApiRoute = ({ name }: Route) =>
    /^\S+ (\/:namespace\?)?\/api(\/|$)/.test(name);

const isPublic = ({ handler }: Route) =>
    Reflect.getMetadata("public", handler) === true;

const isRoleChecked = ({ handler }: Route) => {
    const abilities = Reflect.getMetadata(CHECK_ABILITY, handler) ?? [];
    const guards = Reflect.getMetadata(GUARDS_METADATA, handler) ?? [];
    return (
        abilities.length > 0 &&
        guards.some((guard: unknown) =>
            [AbilitiesGuard, M2MOrAbilitiesGuard].includes(guard as any)
        )
    );
};

describe("Access of API routes (Unit)", () => {
    let apiRoutes: Route[];

    beforeAll(async () => {
        apiRoutes = (await collectRoutes()).filter(isApiRoute);
    });

    it("finds the API routes", () => {
        expect(apiRoutes.length).toBeGreaterThan(100);
    });

    it("has every API route marked public, checked for a role or listed here", () => {
        const undeclared = apiRoutes
            .filter((route) => !isPublic(route) && !isRoleChecked(route))
            .filter(({ name }) => !DECLARED_ROUTES.includes(name))
            .map(({ name, source }) => `${name} -> ${source}`);

        expect(undeclared).toEqual([]);
    });

    it("lists only routes that exist", () => {
        const loginOnly = apiRoutes
            .filter((route) => !isPublic(route) && !isRoleChecked(route))
            .map(({ name }) => name);

        expect(DECLARED_ROUTES.filter((r) => !loginOnly.includes(r))).toEqual(
            []
        );
    });

    it("never marks a route both public and checked for a role", () => {
        const both = apiRoutes
            .filter((route) => isPublic(route) && isRoleChecked(route))
            .map(({ name }) => name);

        expect(both).toEqual([]);
    });
});
