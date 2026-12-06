import { config } from "../config.js";
import { readText, writeText } from "../storage/s3.js";

// A slide's annotations, as a GeoJSON FeatureCollection (the standard format for shapes).
// Coordinates are pixels of level 0: x to the right, y down, from the top-left corner,
// so they don't depend on the viewer, and other tools can read them
export type FeatureCollection = {
  type: "FeatureCollection";
  features: Feature[];
};

type Feature = {
  type: "Feature";
  geometry: { type: string; coordinates: unknown[] };
  properties: Record<string, unknown> | null;
};

// The shapes the viewer can draw
const GEOMETRY_TYPES = ["Point", "LineString", "Polygon"];

// One file per slide in the annotations bucket, e.g. "Leica-4.geojson"
function fileFor(slideId: string): string {
  return `${slideId}.geojson`;
}

// A slide's annotations; an empty collection when none were saved yet
export async function getAnnotations(
  slideId: string,
): Promise<FeatureCollection> {
  const text = await readText(config.s3.annotationsBucket, fileFor(slideId));
  return text ? JSON.parse(text) : { type: "FeatureCollection", features: [] };
}

// Replace a slide's annotations with a new collection
export async function saveAnnotations(
  slideId: string,
  annotations: FeatureCollection,
) {
  await writeText(
    config.s3.annotationsBucket,
    fileFor(slideId),
    JSON.stringify(annotations),
    "application/geo+json",
  );
}

// Check data sent by a browser before storing it.
// Returns what is wrong, or null when it is a FeatureCollection we can store
export function findProblem(data: any): string | null {
  if (data?.type !== "FeatureCollection" || !Array.isArray(data.features)) {
    return "expected a GeoJSON FeatureCollection";
  }
  for (const [i, feature] of data.features.entries()) {
    if (feature?.type !== "Feature") {
      return `feature ${i} is not a GeoJSON Feature`;
    }
    if (!GEOMETRY_TYPES.includes(feature.geometry?.type)) {
      return `feature ${i}: geometry must be one of ${GEOMETRY_TYPES.join(", ")}`;
    }
    if (!Array.isArray(feature.geometry.coordinates)) {
      return `feature ${i}: geometry has no coordinates`;
    }
  }
  return null;
}
