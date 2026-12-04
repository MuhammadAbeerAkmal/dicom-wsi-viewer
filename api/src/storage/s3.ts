import {
  GetObjectCommand,
  ListObjectsV2Command,
  S3Client,
} from "@aws-sdk/client-s3";
import { config } from "../config.js";

export const s3 = new S3Client({
  endpoint: config.s3.endpoint,
  region: config.s3.region,
  credentials: {
    accessKeyId: config.s3.accessKeyId,
    secretAccessKey: config.s3.secretAccessKey,
  },
  // Address files as endpoint/bucket/key, which S3-compatible stores expect
  forcePathStyle: true,
  // Only add checksums where S3 requires them; not every S3-compatible store supports the extras
  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
});

// Each slide is a folder in the bucket, e.g. "Leica-4/"
// Returns the folder names: ["3DHISTECH-1", "Leica-4", ...]
export async function listSlideIds(): Promise<string[]> {
  const result = await s3.send(
    new ListObjectsV2Command({ Bucket: config.s3.bucket, Delimiter: "/" }),
  );
  return (result.CommonPrefixes ?? [])
    .map((prefix) => prefix.Prefix?.replace(/\/$/, ""))
    .filter((id): id is string => Boolean(id));
}

// All file keys of one slide, e.g. ["Leica-4/1.3.6...dcm", "Leica-4/DICOMDIR"]
export async function listSlideFiles(slideId: string): Promise<string[]> {
  const result = await s3.send(
    new ListObjectsV2Command({
      Bucket: config.s3.bucket,
      Prefix: `${slideId}/`,
    }),
  );
  return (result.Contents ?? [])
    .map((object) => object.Key)
    .filter((key): key is string => Boolean(key));
}

// Read part of a file, bytes start..end (both included)
// Also returns the file's total size, which S3 reports in its Content-Range answer
export async function readRange(key: string, start: number, end: number) {
  const result = await s3.send(
    new GetObjectCommand({
      Bucket: config.s3.bucket,
      Key: key,
      Range: `bytes=${start}-${end}`,
    }),
  );
  if (!result.Body) {
    throw new Error(`S3 returned no data for ${key}`);
  }
  const bytes = await result.Body.transformToByteArray();
  const totalSize = Number(result.ContentRange?.split("/")[1] ?? bytes.length);
  return { bytes, totalSize };
}
