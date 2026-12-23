import { ApiProperty } from "@nestjs/swagger";
import {
    IsArray,
    IsIn,
    IsNotEmpty,
    IsOptional,
    IsString,
} from "class-validator";
import { User } from "../../../users/schemas/user.schema";
import { ASSIGNABLE_NAMESPACE_TYPES } from "../../../../lib/namespace-type";
import type { AssignableNamespaceType } from "../../../../lib/namespace-type";

export class CreateNameSpaceDTO {
    @IsString()
    @IsNotEmpty()
    @ApiProperty()
    name: string;

    @IsArray()
    @IsOptional()
    @ApiProperty()
    users: User[];

    @IsString()
    @IsOptional()
    @ApiProperty()
    slug: string;

    @IsIn(ASSIGNABLE_NAMESPACE_TYPES)
    @IsOptional()
    @ApiProperty({ enum: ASSIGNABLE_NAMESPACE_TYPES, required: false })
    type?: AssignableNamespaceType;
}
