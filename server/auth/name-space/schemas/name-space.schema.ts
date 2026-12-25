import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import * as mongoose from "mongoose";
import { UserDocument } from "../../../users/schemas/user.schema";
import {
    ASSIGNABLE_NAMESPACE_TYPES,
    getNamespaceType,
    isCoreNamespace,
} from "../../../../lib/namespace-type";
import type {
    AssignableNamespaceType,
    NamespaceType,
} from "../../../../lib/namespace-type";

export type NameSpaceDocument = NameSpace & mongoose.Document;

export enum NameSpaceEnum {
    Main = "main",
}
@Schema({
    toObject: { virtuals: true },
    toJSON: { virtuals: true },
    timestamps: true,
})
export class NameSpace {
    @Prop({ required: true })
    name: string;

    @Prop({ required: true })
    slug: string;

    @Prop({
        type: [
            {
                type: mongoose.Types.ObjectId,
                required: true,
                ref: "User",
            },
        ],
    })
    users: UserDocument[];

    // Optional: when absent, `namespaceType` is derived from the slug.
    @Prop({ type: String, enum: ASSIGNABLE_NAMESPACE_TYPES, required: false })
    type?: AssignableNamespaceType;

    // TODO: Add logo and description field

    // Virtuals, calculated on read
    readonly isCore: boolean;
    readonly namespaceType: NamespaceType;
}

export const NameSpaceSchema = SchemaFactory.createForClass(NameSpace);

NameSpaceSchema.virtual("isCore").get(function (this: NameSpaceDocument) {
    return isCoreNamespace(this.slug);
});

NameSpaceSchema.virtual("namespaceType").get(function (
    this: NameSpaceDocument
) {
    return getNamespaceType({ slug: this.slug, type: this.type });
});
