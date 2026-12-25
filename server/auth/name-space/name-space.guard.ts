import {
    CanActivate,
    ExecutionContext,
    Injectable,
    NotFoundException,
    Scope,
    UnauthorizedException,
    Inject,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Configuration, FrontendApi } from "@ory/client";
import { resolveIdentityUserId } from "../identity-user-id";
import type { INameSpaceService } from "../../interfaces/name-space.service.interface";

@Injectable({ scope: Scope.REQUEST })
export class NameSpaceGuard implements CanActivate {
    constructor(
        private configService: ConfigService,
        @Inject("NameSpaceService") private nameSpaceService: INameSpaceService
    ) {}

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const request = context.switchToHttp().getRequest();
        const oryConfig = new Configuration({
            basePath: this.configService.get<string>("ory.url"),
            accessToken: this.configService.get<string>("ory.access_token"),
        });

        const namespaceSlug = request.params.namespace;
        const cookie = request.header("Cookie");

        if (!cookie && namespaceSlug) {
            throw new UnauthorizedException();
        }

        if (namespaceSlug && cookie) {
            const { data: session } = await new FrontendApi(
                oryConfig
            ).toSession({ cookie });

            const userId = resolveIdentityUserId(
                session.identity?.traits?.user_id
            );
            const namespace = await this.nameSpaceService.findOne({
                slug: namespaceSlug,
            });

            if (!namespace) {
                throw new NotFoundException();
            }

            // `users` holds ids: ObjectIds on Mongo, uuid strings on Postgres.
            const userHasAccess =
                !!userId &&
                namespace.users.some(
                    (user: any) => String(user?._id ?? user) === userId
                );
            if (!userHasAccess) {
                throw new UnauthorizedException();
            }

            return true;
        }

        return true;
    }
}
