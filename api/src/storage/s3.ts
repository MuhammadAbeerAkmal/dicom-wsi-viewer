import {
  CreateBucketCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
  paginateListObjectsV2,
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

// The seed job uploads this file into a slide's folder last, after all its
// DICOM files. Without it, the slide is missing or still being uploaded
export const READY_MARKER = ".ready";

// Each slide is a folder in the bucket, e.g. "Leica-4/"
// Returns the folders that have the marker: ["3DHISTECH-1", "Leica-4", ...]
export async function listSlideIds(): Promise<string[]> {
  const ids: string[] = [];
  // S3 answers at most 1000 files per request; the paginator asks for the rest
  const pages = paginateListObjectsV2(
    { client: s3 },
    { Bucket: config.s3.bucket },
  );
  for await (const page of pages) {
    for (const object of page.Contents ?? []) {
      const key = object.Key ?? "";
      if (key.endsWith(`/${READY_MARKER}`)) {
        ids.push(key.slice(0, -READY_MARKER.length - 1));
      }
    }
  }
  return ids;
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

// Read a small text file, e.g. JSON. null when the file (or its bucket) doesn't exist
export async function readText(
  bucket: string,
  key: string,
): Promise<string | null> {
  try {
    const result = await s3.send(
      new GetObjectCommand({ Bucket: bucket, Key: key }),
    );
    return (await result.Body?.transformToString()) ?? null;
  } catch (error) {
    if (hasName(error, "NoSuchKey") || hasName(error, "NoSuchBucket")) {
      return null;
    }
    throw error;
  }
}

// Write a small text file. Creates the bucket the first time it is needed
export async function writeText(
  bucket: string,
  key: string,
  text: string,
  contentType: string,
) {
  const put = () =>
    s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: text,
        ContentType: contentType,
      }),
    );
  try {
    await put();
  } catch (error) {
    if (!hasName(error, "NoSuchBucket")) {
      throw error;
    }
    await createBucket(bucket);
    await put();
  }
}

// Create a bucket; fine if another request just created it
async function createBucket(bucket: string) {
  try {
    await s3.send(new CreateBucketCommand({ Bucket: bucket }));
  } catch (error) {
    if (!hasName(error, "BucketAlreadyOwnedByYou")) {
      throw error;
    }
  }
}

// S3 errors are told apart by their name, e.g. "NoSuchKey"
function hasName(error: unknown, name: string): boolean {
  return error instanceof Error && error.name === name;
}
