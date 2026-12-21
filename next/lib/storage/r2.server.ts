import { S3Client } from "@aws-sdk/client-s3";

export const R2_BUCKET = process.env.R2_BUCKET || "chooselife";

const r2ClientConfig = {
  region: "auto",
  endpoint: process.env.R2_ENDPOINT!,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID!,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
  },
};

export const r2Client = new S3Client(r2ClientConfig);

/**
 * For presigned uploads. By default the SDK signs a checksum of the request
 * it presigns, which has no body yet, so storage that verifies checksums
 * rejects every real upload.
 */
export const r2UploadSigningClient = new S3Client({
  ...r2ClientConfig,
  requestChecksumCalculation: "WHEN_REQUIRED",
});
