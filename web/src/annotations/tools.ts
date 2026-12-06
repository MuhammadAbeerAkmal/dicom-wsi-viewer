import Draw, { createBox } from "ol/interaction/Draw";
import type VectorSource from "ol/source/Vector";
import { DEFAULT_COLOR } from "./style";

// The buttons in the toolbar. "navigate" draws nothing: drag pans, scroll zooms.
// "select" edits shapes that are already drawn
export type Tool =
  | "navigate"
  | "select"
  | "polygon"
  | "rectangle"
  | "freehand"
  | "point";

export const TOOLS: { id: Tool; label: string; hint: string }[] = [
  {
    id: "navigate",
    label: "Move",
    hint: "Drag to move, scroll to zoom, click a shape to zoom to it",
  },
  {
    id: "select",
    label: "Select",
    hint: "Click a shape to edit it: drag its corners, set its label and colour. Delete removes it",
  },
  {
    id: "polygon",
    label: "Polygon",
    hint: "Click the corners, double-click to finish. Esc cancels",
  },
  { id: "rectangle", label: "Rectangle", hint: "Click two opposite corners" },
  {
    id: "freehand",
    label: "Freehand",
    hint: "Hold the mouse button and draw",
  },
  { id: "point", label: "Point", hint: "Click to place a marker" },
];

// The OpenLayers drawing tool for a toolbar button. New shapes go into `drawings`,
// with an empty label and the default colour.
// null for "navigate" and "select", which draw nothing
export function createDraw(tool: Tool, drawings: VectorSource): Draw | null {
  const draw = drawingFor(tool, drawings);
  draw?.on("drawend", (event) => {
    event.feature.setProperties({ label: "", color: DEFAULT_COLOR });
  });
  return draw;
}

function drawingFor(tool: Tool, drawings: VectorSource): Draw | null {
  switch (tool) {
    case "polygon":
      return new Draw({ source: drawings, type: "Polygon" });
    case "rectangle":
      // A rectangle is drawn like a circle (centre, then edge), shaped as a box
      return new Draw({
        source: drawings,
        type: "Circle",
        geometryFunction: createBox(),
      });
    case "freehand":
      return new Draw({ source: drawings, type: "Polygon", freehand: true });
    case "point":
      return new Draw({ source: drawings, type: "Point" });
    case "navigate":
    case "select":
      return null;
  }
}
