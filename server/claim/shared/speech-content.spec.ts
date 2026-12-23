import { BadRequestException } from "@nestjs/common";
import { parserInput } from "./speech-content";
import { CreateClaimSchema } from "../dto/claim.dto";

describe("parserInput", () => {
    it("prefers content the server segmented", () => {
        expect(parserInput({ segmentedContent: [["A."]] })).toEqual([["A."]]);
        expect(parserInput({ content: "A. B." })).toBe("A. B.");
    });

    it("does not take a list sent as content for segmented content", () => {
        expect(() => parserInput({ content: [["A."]] })).toThrow(
            BadRequestException
        );
    });

    it("cannot be reached from the public claim endpoint", () => {
        const body = {
            title: "Título",
            content: "Texto.",
            date: "2026-11-12",
            contentModel: "Speech",
            sources: ["https://example.org"],
            recaptcha: "x",
            nameSpace: "main",
        };
        expect(CreateClaimSchema.safeParse(body).success).toBe(true);
        expect(
            CreateClaimSchema.safeParse({ ...body, segmentedContent: [["A."]] })
                .success
        ).toBe(false);
    });
});
