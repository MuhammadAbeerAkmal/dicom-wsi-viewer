import type Feature from "ol/Feature";
import type Polygon from "ol/geom/Polygon";

// The area a shape covers on the glass, in mm². null for points, and when the
// slide does not say how big a pixel is. The map measures in pixels of the most
// detailed level, so: area in pixels² × (mm per pixel)²
export function areaInMm2(
  feature: Feature,
  pixelSpacingMm: number | null,
): number | null {
  const geometry = feature.getGeometry();
  if (!pixelSpacingMm || geometry?.getType() !== "Polygon") {
    return null;
  }
  return (geometry as Polygon).getArea() * pixelSpacingMm ** 2;
}

// e.g. "2.41 mm²", or "350 µm²" for areas smaller than 0.01 mm²
export function formatArea(mm2: number): string {
  return mm2 >= 0.01 ? `${mm2.toFixed(2)} mm²` : `${Math.round(mm2 * 1e6)} µm²`;
}
