import Map from "ol/Map";
import type MapBrowserEvent from "ol/MapBrowserEvent";
import View from "ol/View";
import type Control from "ol/control/Control";
import OverviewMap from "ol/control/OverviewMap";
import ScaleLine from "ol/control/ScaleLine";
import ZoomToExtent from "ol/control/ZoomToExtent";
import { defaults as defaultControls } from "ol/control/defaults";
import TileLayer from "ol/layer/Tile";
import VectorLayer from "ol/layer/Vector";
import Projection from "ol/proj/Projection";
import ImageTile from "ol/source/ImageTile";
import VectorSource from "ol/source/Vector";
import Feature from "ol/Feature";
import TileGrid from "ol/tilegrid/TileGrid";
import "ol/ol.css";
import { getUid } from "ol/util";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { SlideShapes } from "../annotations/AnnotationList";
import AnnotationPanel from "../annotations/AnnotationPanel";
import Toolbar from "../annotations/Toolbar";
import { createEditing } from "../annotations/editing";
import { keepSaved } from "../annotations/saving";
import { annotationStyle } from "../annotations/style";
import { createDraw, type Tool } from "../annotations/tools";
import type { Level, Slide } from "../api/slides";

// How far you may zoom in past the most detailed level (0.25 = up to 4 times bigger)
const MIN_RESOLUTION = 0.25;

// The longer side of the overview box, in screen pixels
const OVERVIEW_SIZE = 200;

// The map of the open slide, and the layer that holds the shapes drawn on it
type Viewer = { map: Map; drawings: VectorSource };

// Shows one slide with OpenLayers: drag to pan, scroll to zoom, or draw shapes.
// onShapesChange hears about the shapes on the slide whenever they change
export default function SlideViewer({
  slide,
  onShapesChange,
}: {
  slide: Slide;
  onShapesChange: (shapes: SlideShapes | null) => void;
}) {
  const target = useRef<HTMLDivElement>(null);
  const viewer = useRef<Viewer | null>(null);
  const [tool, setTool] = useState<Tool>("navigate");
  const [selected, setSelected] = useState<Feature | null>(null);
  const deleteSelected = useRef<() => void>(() => {});
  const [saveStatus, setSaveStatus] = useState("");

  // Build the map when the slide changes, and remove it when it goes away.
  // dispose() also frees its tiles and event listeners.
  // The slide's saved shapes are loaded, and every change is saved
  useEffect(() => {
    const created = createViewer(slide, target.current!);
    viewer.current = created;
    const stopSaving = keepSaved(slide.id, created.drawings, setSaveStatus);
    // Tell App which shapes there are, for the list in the sidebar.
    // Sorted by id, which is the order they were added in
    const reportShapes = () =>
      onShapesChange({
        shapes: created.drawings
          .getFeatures()
          .sort((a, b) => Number(getUid(a)) - Number(getUid(b))),
        pixelSpacingMm: slide.levels[0].pixelSpacingMm,
        zoomTo: (shape) => zoomTo(created.map, shape),
      });
    created.drawings.on("change", reportShapes);
    reportShapes();
    return () => {
      created.drawings.un("change", reportShapes);
      onShapesChange(null);
      stopSaving();
      created.map.dispose();
      viewer.current = null;
    };
  }, [slide, onShapesChange]);

  // The move tool: click a shape (or its label) to zoom to it.
  // Over a shape the mouse becomes a hand, so you can tell it is clickable
  useEffect(() => {
    const current = viewer.current;
    const element = target.current;
    if (!current || !element || tool !== "navigate") {
      return;
    }
    const { map } = current;
    const zoomToShape = (event: MapBrowserEvent) => {
      const shape = map.forEachFeatureAtPixel(
        event.pixel,
        (feature) => feature,
      );
      if (shape instanceof Feature) {
        zoomTo(map, shape);
      }
    };
    const showHand = (event: MapBrowserEvent) => {
      element.style.cursor = map.hasFeatureAtPixel(event.pixel)
        ? "pointer"
        : "";
    };
    map.on("click", zoomToShape);
    map.on("pointermove", showHand);
    return () => {
      map.un("click", zoomToShape);
      map.un("pointermove", showHand);
      element.style.cursor = "";
    };
  }, [slide, tool]);

  // Switch the drawing tool: add the chosen one to the map, remove it again
  // when another tool is chosen. Esc cancels a shape that is half drawn.
  // A finished shape opens the panel at once, so it can get a label
  useEffect(() => {
    const current = viewer.current;
    const draw = current && createDraw(tool, current.drawings);
    if (!current || !draw) {
      return;
    }
    current.map.addInteraction(draw);
    draw.on("drawend", ({ feature }) => {
      setSelected(feature);
      deleteSelected.current = () => {
        current.drawings.removeFeature(feature);
        setSelected(null);
      };
    });
    const cancelOnEsc = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        draw.abortDrawing();
      }
    };
    window.addEventListener("keydown", cancelOnEsc);
    return () => {
      current.map.removeInteraction(draw);
      window.removeEventListener("keydown", cancelOnEsc);
      setSelected(null);
    };
  }, [slide, tool]);

  useEffect(() => {
    const current = viewer.current;
    if (!current || tool !== "select") {
      return;
    }
    const editing = createEditing(current.drawings, setSelected);
    editing.interactions.forEach((i) => current.map.addInteraction(i));
    deleteSelected.current = editing.deleteSelected;
    const deleteOnKey = (event: KeyboardEvent) => {
      const typing = event.target instanceof HTMLInputElement;
      if (!typing && (event.key === "Delete" || event.key === "Backspace")) {
        editing.deleteSelected();
      }
    };
    window.addEventListener("keydown", deleteOnKey);
    return () => {
      editing.interactions.forEach((i) => current.map.removeInteraction(i));
      window.removeEventListener("keydown", deleteOnKey);
      setSelected(null);
    };
  }, [slide, tool]);

  // Give the overview box the same shape as the slide, so it has no empty bars.
  // index.css reads these two values
  const { width, height } = slide.levels[0];
  const scale = OVERVIEW_SIZE / Math.max(width, height);
  const overviewSize = {
    "--overview-width": `${Math.round(width * scale)}px`,
    "--overview-height": `${Math.round(height * scale)}px`,
  } as CSSProperties;

  return (
    <>
      <div
        ref={target}
        className={tool === "navigate" ? "viewer" : "viewer drawing"}
        style={overviewSize}
      />
      <Toolbar tool={tool} onChange={setTool} />
      {saveStatus && (
        <p className="save-status" role="status">
          {saveStatus}
        </p>
      )}
      {selected && (
        // key: a fresh panel for each shape, so it shows that shape's values
        <AnnotationPanel
          key={getUid(selected)}
          feature={selected}
          onDelete={() => deleteSelected.current()}
        />
      )}
    </>
  );
}

// Zoom smoothly to a shape, with some room around it.
// A point has no size, so zoom in to full detail, not further
function zoomTo(map: Map, shape: Feature) {
  const geometry = shape.getGeometry();
  if (geometry) {
    map.getView().fit(geometry.getExtent(), {
      padding: [80, 80, 80, 80],
      minResolution: 1,
      duration: 400,
    });
  }
}

function createViewer(slide: Slide, target: HTMLElement): Viewer {
  // Map units are pixels of the most detailed level. OpenLayers' y axis points up,
  // so the slide lies below 0: top-left corner (0, 0), bottom-right (width, -height)
  const { width, height, pixelSpacingMm } = slide.levels[0];
  const extent = [0, -height, width, 0];
  const projection = new Projection({
    code: "slide-pixels",
    units: "pixels",
    extent,
    // How many metres one pixel is on the real glass slide; the scale bar needs it
    metersPerUnit: pixelSpacingMm ? pixelSpacingMm / 1000 : undefined,
  });

  // OpenLayers counts zoom from the smallest picture up, DICOM levels from the biggest down
  const smallestFirst = [...slide.levels].reverse();
  const tileGrid = new TileGrid({
    extent,
    // resolution = how many level-0 pixels one screen pixel covers at that zoom
    resolutions: smallestFirst.map((level) => width / level.width),
    tileSizes: smallestFirst.map((level) => [
      level.tileWidth,
      level.tileHeight,
    ]),
  });

  // Where OpenLayers fetches each tile. The main view and the overview each get their own
  const createSource = () =>
    new ImageTile({
      projection,
      tileGrid,
      url: (zoom, column, row) => {
        const level = slide.levels.length - 1 - zoom;
        return `/api/slides/${encodeURIComponent(slide.id)}/levels/${level}/tiles/${column}/${row}`;
      },
    });

  // Shapes the user draws, in a layer above the tiles
  const drawings = new VectorSource();

  const map = new Map({
    target,
    layers: [
      // extent on the layer cuts off the padding of tiles at the right and bottom edge
      new TileLayer({ source: createSource(), extent }),
      new VectorLayer({
        source: drawings,
        style: (feature) => annotationStyle(feature, false),
      }),
    ],
    controls: defaultControls().extend(
      createControls(slide.levels[0], createSource(), projection, extent),
    ),
    view: new View({
      projection,
      extent,
      constrainOnlyCenter: true,
      minResolution: MIN_RESOLUTION,
    }),
  });
  map.getView().fit(extent);
  return { map, drawings };
}

// The extra buttons and panels on top of the slide
function createControls(
  { width, height, pixelSpacingMm }: Level,
  source: ImageTile,
  projection: Projection,
  extent: number[],
): Control[] {
  const controls: Control[] = [
    // A small picture of the whole slide, with a box showing where you are
    new OverviewMap({
      layers: [new TileLayer({ source, extent })],
      // One fixed zoom, so the overview always shows the whole slide
      view: new View({
        projection,
        extent,
        showFullExtent: true,
        center: [width / 2, -height / 2],
        resolutions: [Math.max(width, height) / OVERVIEW_SIZE],
        zoom: 0,
      }),
      collapsed: false,
      // The overview sits at the right edge, so the arrows point right to hide it
      // and left to bring it back
      collapseLabel: "›",
      label: "‹",
      tipLabel: "Overview",
    }),
    // A button that zooms back out to the whole slide
    new ZoomToExtent({ extent, label: "⤢", tipLabel: "Show whole slide" }),
  ];
  // A scale bar only makes sense when we know the real size of a pixel
  if (pixelSpacingMm) {
    controls.push(new ScaleLine({ units: "metric" }));
  }
  return controls;
}
