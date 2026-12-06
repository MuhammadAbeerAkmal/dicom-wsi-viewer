import type Feature from "ol/Feature";
import { useState } from "react";
import { COLORS, DEFAULT_COLOR } from "./style";

// Details of the selected shape: its label and colour, and a button to delete it
export default function AnnotationPanel({
  feature,
  onDelete,
}: {
  feature: Feature;
  onDelete: () => void;
}) {
  const [label, setLabel] = useState<string>(feature.get("label") ?? "");
  const [color, setColor] = useState<string>(
    feature.get("color") ?? DEFAULT_COLOR,
  );

  // Store a change on the shape itself, and redraw it
  function update(key: "label" | "color", value: string) {
    feature.set(key, value);
    feature.changed();
  }

  return (
    <aside className="annotation-panel" aria-label="Selected annotation">
      <label>
        Label
        <input
          value={label}
          placeholder="e.g. tumour"
          onChange={(event) => {
            setLabel(event.target.value);
            update("label", event.target.value);
          }}
        />
      </label>
      <div className="colors" role="group" aria-label="Colour">
        {COLORS.map((choice) => (
          <button
            key={choice}
            type="button"
            aria-label={choice}
            aria-pressed={color === choice}
            style={{ background: choice }}
            onClick={() => {
              setColor(choice);
              update("color", choice);
            }}
          />
        ))}
      </div>
      <button type="button" className="delete" onClick={onDelete}>
        Delete
      </button>
    </aside>
  );
}
