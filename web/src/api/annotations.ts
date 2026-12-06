import type Feature from "ol/Feature";
import GeoJSON from "ol/format/GeoJSON";

// Loads and saves a slide's annotations through the api, as GeoJSON
//
// The api stores y pointing down from the slide's top-left corner (like the
// slide's pixels), OpenLayers has y pointing up. So every y is flipped on the way
// in and on the way out: (x, y) <-> (x, -y)

const format = new GeoJSON();

function annotationsUrl(slideId: string): string {
  return `/api/slides/${encodeURIComponent(slideId)}/annotations`;
}

// Mirror a shape top-to-bottom around y = 0
function flipY(feature: Feature): Feature {
  feature.getGeometry()?.scale(1, -1, [0, 0]);
  return feature;
}

// The saved shapes of a slide, ready to put on the map
export async function loadAnnotations(slideId: string): Promise<Feature[]> {
  const response = await fetch(annotationsUrl(slideId));
  if (!response.ok) {
    throw new Error(`loading annotations answered ${response.status}`);
  }
  return format.readFeatures(await response.json()).map(flipY);
}

// The shapes as GeoJSON text, in the api's coordinates.
// Copies are flipped, so the shapes on the map stay as they are
export function toGeoJson(features: Feature[]): string {
  return format.writeFeatures(
    features.map((feature) => flipY(feature.clone())),
  );
}

// Replace the slide's saved shapes with these (GeoJSON text from toGeoJson)
export async function saveAnnotations(
  slideId: string,
  geoJson: string,
): Promise<void> {
  const response = await fetch(annotationsUrl(slideId), {
    method: "PUT",
    headers: { "Content-Type": "application/geo+json" },
    body: geoJson,
  });
  if (!response.ok) {
    throw new Error(`saving annotations answered ${response.status}`);
  }
}
