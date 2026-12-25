import {
    CanActivate,
    ExecutionContext,
    Injectable,
    NotFoundException,
    UnauthorizedException,
} from "@nestjs/common";
import { NameSpaceService } from "./name-space.service";

/** Runs after SessionOrM2MGuard, which sets `request.user`. */
@Injectable()
export class NameSpaceGuard implements CanActivate {
    constructor(private readonly nameSpaceService: NameSpaceService) {}

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const request = context.switchToHttp().getRequest();
        const slug = request.params.namespace;
        if (!slug) {
            return true;
        }

        const userId = request.user?._id?.toString();
        if (!userId) {
            throw new UnauthorizedException();
        }

        const namespace = await this.nameSpaceService.findOne({ slug });
        if (!namespace) {
            throw new NotFoundException();
        }
        if (!namespace.users.some((user) => user._id.toString() === userId)) {
            throw new UnauthorizedException();
        }
        return true;
    }
}
