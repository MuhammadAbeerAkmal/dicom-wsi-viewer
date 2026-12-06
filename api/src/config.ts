// All api settings in one place. Values come from environment variables,
// with defaults that match compose.yaml for local development
export const config = {
  port: Number(process.env.PORT || 3000),
  s3: {
    endpoint: process.env.S3_ENDPOINT ?? "http://localhost:8333",
    region: process.env.S3_REGION ?? "eu-central-1",
    accessKeyId: process.env.S3_ACCESS_KEY ?? "wsi-viewer-dev",
    secretAccessKey: process.env.S3_SECRET_KEY ?? "wsi-viewer-dev-secret",
    bucket: process.env.S3_BUCKET ?? "slides",
    annotationsBucket: process.env.S3_ANNOTATIONS_BUCKET ?? "annotations",
  },
};
