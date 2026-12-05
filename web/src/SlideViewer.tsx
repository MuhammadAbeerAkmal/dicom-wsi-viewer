import Map from "ol/Map";
import View from "ol/View";
import TileLayer from "ol/layer/Tile";
import Projection from "ol/proj/Projection";
import ImageTile from "ol/source/ImageTile";
import TileGrid from "ol/tilegrid/TileGrid";
import "ol/ol.css";
import { useEffect, useRef } from "react";
import type { Slide } from "./api";

// How far you may zoom in past the most detailed level (0.25 = up to 4 times bigger)
const MIN_RESOLUTION = 0.25;

// Shows one slide with OpenLayers: drag to pan, scroll to zoom
export default function SlideViewer({ slide }: { slide: Slide }) {
  const target = useRef<HTMLDivElement>(null);

  // Build the map when the slide changes, and remove it when it goes away
  useEffect(() => {
    const map = createMap(slide, target.current!);
    return () => map.setTarget(undefined);
  }, [slide]);

  return <div ref={target} className="viewer" />;
}

function createMap(slide: Slide, target: HTMLElement): Map {
  // Map units are pixels of the most detailed level. OpenLayers' y axis points up,
  // so the slide lies below 0: top-left corner (0, 0), bottom-right (width, -height)
  const { width, height } = slide.levels[0];
  const extent = [0, -height, width, 0];
  const projection = new Projection({
    code: "slide-pixels",
    units: "pixels",
    extent,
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

  const source = new ImageTile({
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
    layers: [new TileLayer({ source, extent })],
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
