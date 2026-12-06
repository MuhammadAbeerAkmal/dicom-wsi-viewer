import type Feature from "ol/Feature";
import Modify from "ol/interaction/Modify";
import Select from "ol/interaction/Select";
import type VectorSource from "ol/source/Vector";
import { annotationStyle } from "./style";

// The select tool: click a shape to select it, then drag its corners to change it
// onSelect is told which shape is selected (null when none)
export function createEditing(
  drawings: VectorSource,
  onSelect: (feature: Feature | null) => void,
) {
  const select = new Select({
    style: (feature) => annotationStyle(feature, true),
  });
  const selected = select.getFeatures();
  const modify = new Modify({ features: selected });

  select.on("select", () => {
    onSelect(selected.getLength() > 0 ? selected.item(0) : null);
  });

  // Remove the selected shape from the map
  function deleteSelected() {
    if (selected.getLength() === 0) {
      return;
    }
    const feature = selected.item(0);
    selected.clear();
    drawings.removeFeature(feature);
    onSelect(null);
  }

  return { interactions: [select, modify], deleteSelected };
}
