import type { FeatureLike } from "ol/Feature";
import { Circle, Fill, Stroke, Style, Text } from "ol/style";

// Colours to choose from: red, orange, green, blue, purple
export const COLORS = ["#e53935", "#fb8c00", "#43a047", "#1e88e5", "#8e24aa"];
export const DEFAULT_COLOR = "#1e88e5";

// How a shape looks: its colour as outline and see-through fill, its label as text.
// A selected shape gets a thicker outline and a stronger fill
export function annotationStyle(
  feature: FeatureLike,
  selected: boolean,
): Style {
  const color: string = feature.get("color") ?? DEFAULT_COLOR;
  const isPoint = feature.getGeometry()?.getType() === "Point";
  return new Style({
    stroke: new Stroke({ color, width: selected ? 4 : 2 }),
    // Two more hex digits make the colour see-through: 1a = 10%, 40 = 25%
    fill: new Fill({ color: color + (selected ? "40" : "1a") }),
    image: new Circle({
      radius: selected ? 8 : 6,
      fill: new Fill({ color }),
      stroke: new Stroke({ color: "white", width: 2 }),
    }),
    text: new Text({
      text: feature.get("label") ?? "",
      font: "bold 14px system-ui, sans-serif",
      fill: new Fill({ color: "#111" }),
      stroke: new Stroke({ color: "white", width: 3 }),
      offsetY: isPoint ? -18 : 0, // above a point, in the middle of a shape
      overflow: true, // show the label even if it is wider than the shape
    }),
  });
}
