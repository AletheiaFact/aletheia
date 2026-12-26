import { ConfigService } from "@nestjs/config";
import { FileManagementService } from "./file-management.service";

const upload = vi.fn();

vi.mock("aws-sdk", () => ({
    S3: vi.fn(function () {
        return { upload };
    }),
}));

const file = {
    originalname: "photo.png",
    buffer: Buffer.from("image"),
} as Express.Multer.File;

async function uploadedUrl(aws: Record<string, string>, location: string) {
    upload.mockReturnValue({
        promise: () => Promise.resolve({ Location: location, Key: "photo.png" }),
    });
    const service = new FileManagementService(
        new ConfigService({ aws: { bucket: "aletheia", ...aws } })
    );
    return (await service.upload(file)).FileURL;
}

describe("FileManagementService file URL", () => {
    it("swaps the internal endpoint for the public one", async () => {
        const url = await uploadedUrl(
            {
                endpoint: "http://localstack:4566",
                public_endpoint: "https://s3.aletheia.local",
            },
            "http://localstack:4566/aletheia/photo.png"
        );

        expect(url).toBe("https://s3.aletheia.local/aletheia/photo.png");
    });

    it("keeps the storage URL when there is no public endpoint", async () => {
        const url = await uploadedUrl(
            { endpoint: "http://localhost:4566" },
            "http://localhost:4566/aletheia/photo.png"
        );

        expect(url).toBe("http://localhost:4566/aletheia/photo.png");
    });

    it("keeps the storage URL when it is not on the configured endpoint", async () => {
        const url = await uploadedUrl(
            { public_endpoint: "https://s3.aletheia.local" },
            "https://aletheia.s3.amazonaws.com/photo.png"
        );

        expect(url).toBe("https://aletheia.s3.amazonaws.com/photo.png");
    });
});
