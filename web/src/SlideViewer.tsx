import Map from "ol/Map";
import View from "ol/View";
import type Control from "ol/control/Control";
import OverviewMap from "ol/control/OverviewMap";
import ScaleLine from "ol/control/ScaleLine";
import ZoomToExtent from "ol/control/ZoomToExtent";
import { defaults as defaultControls } from "ol/control/defaults";
import TileLayer from "ol/layer/Tile";
import Projection from "ol/proj/Projection";
import ImageTile from "ol/source/ImageTile";
import TileGrid from "ol/tilegrid/TileGrid";
import "ol/ol.css";
import { useEffect, useRef, type CSSProperties } from "react";
import type { Level, Slide } from "./api";

// How far you may zoom in past the most detailed level (0.25 = up to 4 times bigger)
const MIN_RESOLUTION = 0.25;

// The longer side of the overview box, in screen pixels
const OVERVIEW_SIZE = 200;

// Shows one slide with OpenLayers: drag to pan, scroll to zoom
export default function SlideViewer({ slide }: { slide: Slide }) {
  const target = useRef<HTMLDivElement>(null);

  // Build the map when the slide changes, and remove it when it goes away.
  // dispose() also frees its tiles and event listeners
  useEffect(() => {
    const map = createMap(slide, target.current!);
    return () => map.dispose();
  }, [slide]);

  // Give the overview box the same shape as the slide, so it has no empty bars.
  // index.css reads these two values
  const { width, height } = slide.levels[0];
  const scale = OVERVIEW_SIZE / Math.max(width, height);
  const overviewSize = {
    "--overview-width": `${Math.round(width * scale)}px`,
    "--overview-height": `${Math.round(height * scale)}px`,
  } as CSSProperties;

  return <div ref={target} className="viewer" style={overviewSize} />;
}

function createMap(slide: Slide, target: HTMLElement): Map {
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

  const map = new Map({
    target,
    // extent on the layer cuts off the padding of tiles at the right and bottom edge
    layers: [new TileLayer({ source: createSource(), extent })],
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
  return map;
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
