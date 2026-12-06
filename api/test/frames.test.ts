import { expect, it } from "vitest";
import { frameAt, type FrameIndex } from "../src/dicom/frames.js";

it("finds the frame of a tile, or null outside the slide", () => {
  // 3 columns × 2 rows of tiles, stored row by row (TILED_FULL)
  const frames = Array.from({ length: 6 }, (_, i) => ({
    start: i * 100,
    length: 100,
  }));
  const index: FrameIndex = { frames, columns: 3, rows: 2, positions: null };

  expect(frameAt(index, 0, 0)).toEqual(frames[0]);
  expect(frameAt(index, 0, 1)).toEqual(frames[3]); // first tile of the second row
  expect(frameAt(index, 3, 0)).toBeNull(); // right of the slide
  expect(frameAt(index, -1, 0)).toBeNull();
  expect(frameAt(index, Number("abc"), 0)).toBeNull();
});
