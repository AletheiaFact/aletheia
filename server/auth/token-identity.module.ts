import { Global, Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { MongooseModule } from "@nestjs/mongoose";
import { User, UserSchema } from "../users/schemas/user.schema";
import OryModule from "./ory/ory.module";
import { TokenIdentityService } from "./token-identity.service";

@Global()
@Module({
    imports: [
        ConfigModule,
        OryModule,
        MongooseModule.forFeature([{ name: User.name, schema: UserSchema }]),
    ],
    providers: [TokenIdentityService],
    exports: [TokenIdentityService],
})
export class TokenIdentityModule {}
