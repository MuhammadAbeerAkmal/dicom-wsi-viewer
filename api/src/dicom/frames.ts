import { firstItem, readHeader, type Header } from "./header.js";
import { ITEM, ITEM_GROUP, type PixelData } from "./pixel-data.js";
import { readRange } from "../storage/s3.js";

// Where one frame (tile) is in the file: its first byte and its size
export type Frame = { start: number; length: number };

// Everything needed to find a tile in one file
export type FrameIndex = {
  frames: Frame[]; // where each frame is, in stored order
  columns: number; // tiles across
  rows: number; // tiles down
  // TILED_SPARSE only: which frame sits at "column,row"
  // (TILED_FULL needs no map: frames are stored row by row)
  positions: Map<string, number> | null;
};

const ITEM_LABEL_SIZE = 8; // (FFFE,E000) + a 4-byte length
const SCAN_CHUNK = 8 * 1024 * 1024; // 8 MB: read this much at a time while scanning

// Read a file's header and build its frame index
async function buildIndex(key: string): Promise<FrameIndex> {
  const { header, pixelData } = await readHeader(key);
  if (!pixelData) {
    throw new Error(`${key} has no pixel data`);
  }
  return {
    frames: await findFrames(key, header, pixelData),
    columns: Math.ceil(header.TotalPixelMatrixColumns / header.Columns),
    rows: Math.ceil(header.TotalPixelMatrixRows / header.Rows),
    positions:
      header.DimensionOrganizationType === "TILED_FULL"
        ? null
        : findPositions(header),
  };
}

// Find where every frame of a file is. Three ways, depending on the file:
// 1. uncompressed: all frames have the same size, so calculate
// 2. compressed with an Extended Offset Table: the header lists them
// 3. compressed without a table: walk the item labels once
async function findFrames(
  key: string,
  header: Header,
  pixelData: PixelData,
): Promise<Frame[]> {
  const count = Number(header.NumberOfFrames ?? 1);

  // 1. Uncompressed: frame size = width × height × colours × bytes per colour
  if (pixelData.length !== null) {
    const size =
      header.Rows *
      header.Columns *
      header.SamplesPerPixel *
      (header.BitsAllocated / 8);
    return Array.from({ length: count }, (_, i) => ({
      start: pixelData.start + i * size,
      length: size,
    }));
  }

  // The first item is the Basic Offset Table, which the frames come after.
  // (DICOM requires it to be empty when an Extended Offset Table exists)
  const firstItemStart = pixelData.start + ITEM_LABEL_SIZE;

  // 2. Extended Offset Table (7FE0,0001): 64-bit numbers, one per frame,
  //    counted from the first frame's item label
  if (header.ExtendedOffsetTable && header.ExtendedOffsetTableLengths) {
    const offsets = new DataView(header.ExtendedOffsetTable[0]);
    const lengths = new DataView(header.ExtendedOffsetTableLengths[0]);
    return Array.from({ length: count }, (_, i) => ({
      start:
        firstItemStart +
        Number(offsets.getBigUint64(i * 8, true)) +
        ITEM_LABEL_SIZE,
      length: Number(lengths.getBigUint64(i * 8, true)),
    }));
  }

  // 3. No table: scan the labels
  const frames = await scanFrames(key, pixelData.start);
  if (frames.length !== count) {
    // e.g. a frame split over several items, which we don't support yet
    throw new Error(`${key}: found ${frames.length} items for ${count} frames`);
  }
  return frames;
}

// TILED_SPARSE: the header says where each frame belongs, as the pixel position
// of its top-left corner (counted from 1), in the Per-Frame Functional Groups
function findPositions(header: Header): Map<string, number> {
  const positions = new Map<string, number>();
  const perFrame = header.PerFrameFunctionalGroupsSequence;
  const items = Array.isArray(perFrame) ? perFrame : perFrame ? [perFrame] : [];
  items.forEach((item, frame) => {
    const plane = firstItem(item.PlanePositionSlideSequence);
    if (!plane) {
      return; // a frame without a position can't be placed, so leave it out
    }
    const column =
      (plane.ColumnPositionInTotalImagePixelMatrix - 1) / header.Columns;
    const row = (plane.RowPositionInTotalImagePixelMatrix - 1) / header.Rows;
    const place = `${column},${row}`;
    // Several focal planes can share a place; keep the first one
    if (!positions.has(place)) {
      positions.set(place, frame);
    }
  });
  return positions;
}

// Which frame holds the tile at this column and row (from 0, top left)?
// null when there is no tile there: outside the image, or empty glass in a sparse file
export function frameAt(
  index: FrameIndex,
  column: number,
  row: number,
): Frame | null {
  if (
    !Number.isInteger(column) ||
    !Number.isInteger(row) ||
    column < 0 ||
    row < 0 ||
    column >= index.columns ||
    row >= index.rows
  ) {
    return null;
  }
  const frame = index.positions
    ? index.positions.get(`${column},${row}`)
    : row * index.columns + column;
  return frame === undefined ? null : (index.frames[frame] ?? null);
}

// Walk the item labels: read a label, note the frame, jump over it, repeat
// Reads the file in big chunks, so a few S3 requests cover thousands of labels
async function scanFrames(
  key: string,
  pixelDataStart: number,
): Promise<Frame[]> {
  const frames: Frame[] = [];
  let chunk: Uint8Array = new Uint8Array(0);
  let chunkStart = 0;
  let position = pixelDataStart;
  let isOffsetTable = true; // the first item is the Basic Offset Table, not a frame

  while (true) {
    // Load the next chunk when the label isn't inside the current one
    if (position + ITEM_LABEL_SIZE > chunkStart + chunk.length) {
      chunk = (await readRange(key, position, position + SCAN_CHUNK - 1)).bytes;
      chunkStart = position;
      if (chunk.length < ITEM_LABEL_SIZE) {
        throw new Error(`${key}: pixel data ends without an end marker`);
      }
    }
    const label = new DataView(
      chunk.buffer,
      chunk.byteOffset + position - chunkStart,
      ITEM_LABEL_SIZE,
    );
    const group = label.getUint16(0, true);
    const element = label.getUint16(2, true);
    const length = label.getUint32(4, true);

    if (group !== ITEM_GROUP || element !== ITEM) {
      return frames; // the end marker (FFFE,E0DD)
    }
    if (!isOffsetTable) {
      frames.push({ start: position + ITEM_LABEL_SIZE, length });
    }
    isOffsetTable = false;
    position += ITEM_LABEL_SIZE + length;
  }
}

// Frame indexes never change, so each file is indexed once and then remembered
const cache = new Map<string, Promise<FrameIndex>>();

export function getFrameIndex(key: string): Promise<FrameIndex> {
  let index = cache.get(key);
  if (!index) {
    index = buildIndex(key);
    cache.set(key, index);
    // Don't remember failures (e.g. storage was down): try again next time
    index.catch(() => cache.delete(key));
  }
  return index;
}
