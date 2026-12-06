import type VectorSource from "ol/source/Vector";
import {
  loadAnnotations,
  saveAnnotations,
  toGeoJson,
} from "../api/annotations";

// How long to wait after the last change before saving, in milliseconds
// Dragging a corner or typing a label changes a shape many times a second
const SAVE_DELAY = 500;

// How long "All changes saved" stays visible, in milliseconds
const SAVED_VISIBLE = 2000;

// Load a slide's saved shapes into `drawings`, then save after every change.
// onStatus gets a short message for the user. Returns a function that stops it
export function keepSaved(
  slideId: string,
  drawings: VectorSource,
  onStatus: (message: string) => void,
): () => void {
  let stopped = false;
  let timer: number | undefined;
  // Saves run one after another, so an older save never overwrites a newer one
  let lastSave = Promise.resolve();
  let hideTimer: number | undefined;

  // Tell the user, unless this slide is closed already
  function report(message: string) {
    if (!stopped) {
      window.clearTimeout(hideTimer); // a newer message replaces a pending hide
      onStatus(message);
    }
  }

  function save() {
    timer = undefined;
    // Take the shapes now; changes made while this save runs go in the next one
    const geoJson = toGeoJson(drawings.getFeatures());
    report("Saving…");
    lastSave = lastSave
      .then(() => saveAnnotations(slideId, geoJson))
      .then(
        () => {
          report("All changes saved");
          hideTimer = window.setTimeout(() => report(""), SAVED_VISIBLE);
        },
        () => report("Could not save. It is tried again with your next change"),
      );
  }

  function saveSoon() {
    window.clearTimeout(timer);
    timer = window.setTimeout(save, SAVE_DELAY);
  }

  report("Loading annotations…");
  loadAnnotations(slideId).then(
    (features) => {
      if (stopped) {
        return;
      }
      drawings.addFeatures(features);
      // Only now: saving before loading would replace the saved shapes with nothing
      drawings.on("change", saveSoon);
      report("");
    },
    () => report("Could not load annotations. Changes are not saved"),
  );

  return () => {
    stopped = true;
    drawings.un("change", saveSoon);
    // A change still waiting is saved right away, e.g. when you open another slide
    if (timer !== undefined) {
      window.clearTimeout(timer);
      save();
    }
  };
}
