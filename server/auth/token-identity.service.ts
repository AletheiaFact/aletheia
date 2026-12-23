import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Configuration, OAuth2Api } from "@ory/client";
import { InjectModel } from "@nestjs/mongoose";
import { Model } from "mongoose";
import { User, UserDocument } from "../users/schemas/user.schema";
import OryService from "./ory/ory.service";
import { toError } from "../util/error-handling";

export interface AuthenticatedUser {
    isM2M: boolean;
    _id?: string;
    id?: string;
    role: Record<string, string>;
    status?: string;
    clientId?: string;
    subject?: string;
    scopes?: string[];
    namespace?: string;
}

export interface OryIdentity {
    id: string;
    state?: string;
}

/** The fields of a user document that decide identity and access. */
export interface IdentityAccount {
    _id: unknown;
    oryId: string;
    role: object;
}

/**
 * Centralizes Hydra token introspection, identity resolution, and
 * request.user shaping shared by M2MGuard, SessionGuard, and McpAuthGuard.
 */
@Injectable()
export class TokenIdentityService {
    private readonly logger = new Logger(TokenIdentityService.name);

    constructor(
        private readonly configService: ConfigService,
        private readonly oryService: OryService,
        @InjectModel(User.name)
        private readonly userModel: Model<UserDocument>
    ) {}

    async introspect(token: string): Promise<Record<string, any> | null> {
        try {
            const hydraConfig = new Configuration({
                basePath: this.configService.get<string>("ory.hydra.url"),
                accessToken: this.configService.get<string>("ory.access_token"),
            });
            const hydraApi = new OAuth2Api(hydraConfig);
            const { data } = await hydraApi.introspectOAuth2Token({ token });
            return data;
        } catch (error) {
            const err = toError(error);
            this.logger.error(
                `Token introspection failed: ${err.message}`,
                err.stack
            );
            return null;
        }
    }

    /**
     * Affiliation is enforced only when `app_affiliation` is configured for the
     * deployment. When it is set, the identity's trait must match it exactly;
     * when it is not set (e.g. CI/test/dev), affiliation is not enforced. This
     * mirrors the platform's long-standing SessionGuard behavior (`trait ===
     * expected`) — the refactor must preserve it, not tighten it.
     */
    isAffiliationValid(traits: any): boolean {
        const expected = this.configService.get<string>("app_affiliation");
        return traits?.app_affiliation === expected;
    }

    /**
     * Who the caller is and what they may do come from our database. The
     * identity traits only point at the user document: Ory lets people update
     * their own traits, so a document is accepted only when it is linked to
     * this identity.
     */
    buildIdentityUser(
        identity: OryIdentity | undefined,
        user: IdentityAccount | null | undefined
    ): AuthenticatedUser | null {
        if (!identity?.id || !user || user.oryId !== identity.id) {
            return null;
        }
        const id = String(user._id);
        return {
            isM2M: false,
            _id: id,
            id,
            role: { ...(user.role as Record<string, string>) },
            status: identity.state,
        };
    }

    private findAccount(oryId: string): Promise<IdentityAccount | null> {
        return this.userModel
            .findOne({ oryId })
            .select("_id oryId role")
            .lean<IdentityAccount>()
            .exec();
    }

    shapeM2MUser(introspection: Record<string, any>): AuthenticatedUser {
        return {
            isM2M: true,
            clientId: introspection.client_id,
            subject: introspection.sub,
            scopes: introspection.scope?.split(" "),
            role: { main: "integration" },
            namespace: "main",
        };
    }

    /**
     * Resolves a bearer token to an AuthenticatedUser, or null to deny.
     * Never throws, so guards can rely on null-or-user without a catch.
     * User tokens are scope-blind by design: authorization comes from the
     * Kratos role (CASL), not OAuth scopes; only the M2M shape carries scopes.
     */
    async resolveBearerToken(token: string): Promise<AuthenticatedUser | null> {
        const introspection = await this.introspect(token);
        if (!introspection?.active) return null;

        const isM2M =
            introspection.client_id &&
            introspection.sub === introspection.client_id;
        if (isM2M) return this.shapeM2MUser(introspection);

        let identity;
        try {
            identity = await this.oryService.getIdentity(introspection.sub);
        } catch (error) {
            const err = toError(error);
            this.logger.error(
                `Identity lookup failed: ${err.message}`,
                err.stack
            );
            return null;
        }
        const traits = identity?.traits;
        if (!traits) {
            this.logger.warn("Bearer identity has no traits");
            return null;
        }
        if (!this.isAffiliationValid(traits)) {
            this.logger.warn("Bearer identity failed affiliation check");
            return null;
        }
        if (identity.state !== "active") {
            this.logger.warn("Bearer identity is not active");
            return null;
        }
        try {
            const user = this.buildIdentityUser(
                identity,
                await this.findAccount(identity.id)
            );
            if (!user) {
                this.logger.warn("Bearer identity is not linked to a user");
            }
            return user;
        } catch (error) {
            const err = toError(error);
            this.logger.error(`User lookup failed: ${err.message}`, err.stack);
            return null;
        }
    }
}
