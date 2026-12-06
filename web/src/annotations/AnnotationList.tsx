import type Feature from "ol/Feature";
import { getUid } from "ol/util";
import { areaInMm2, formatArea } from "./area";
import { DEFAULT_COLOR } from "./style";

// The shapes on the open slide, and how to zoom to one of them.
// SlideViewer gives this to App, which shows the list in the sidebar
export type SlideShapes = {
  shapes: Feature[];
  pixelSpacingMm: number | null;
  zoomTo: (shape: Feature) => void;
};

// All annotations of the open slide: colour, label and area. Click one to zoom to it
export default function AnnotationList({
  shapes,
  pixelSpacingMm,
  zoomTo,
}: SlideShapes) {
  return (
    <section className="annotation-list" aria-label="Annotations">
      <h2>Annotations ({shapes.length})</h2>
      {shapes.length === 0 ? (
        <p className="hint">Draw a shape to see it here.</p>
      ) : (
        <ul>
          {shapes.map((shape) => {
            const isPoint = shape.getGeometry()?.getType() === "Point";
            const area = areaInMm2(shape, pixelSpacingMm);
            return (
              <li key={getUid(shape)}>
                <button
                  type="button"
                  title="Zoom to it"
                  onClick={() => zoomTo(shape)}
                >
                  <span
                    className={isPoint ? "swatch point" : "swatch"}
                    style={{ background: shape.get("color") ?? DEFAULT_COLOR }}
                  />
                  <span className="name">
                    {shape.get("label") || (isPoint ? "Point" : "Shape")}
                  </span>
                  {area !== null && (
                    <span className="area">{formatArea(area)}</span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
