import { readHeader, summariseHeader } from "../dicom/header.js";
import { listSlideFiles, READY_MARKER } from "../storage/s3.js";
import type { PixelData } from "../dicom/pixel-data.js";

// What one file's header says, plus where its pixel data starts
export type FileInfo = ReturnType<typeof summariseHeader> & {
  pixelData: PixelData | null;
};

// A slide, ready for the viewer.
export type Slide = {
  id: string;
  levels: FileInfo[]; // zoom levels, most detailed first: the pyramid
  extras: FileInfo[]; // label, overview, thumbnail
  other: string[]; // files we don't use, e.g. DICOMDIR or LOCALIZER images
  unreadable: { key: string; error: string }[]; // files that couldn't be read
};

const EXTRA_TYPES = ["LABEL", "OVERVIEW", "THUMBNAIL"];

// Returns null if the slide doesn't exist or is still being uploaded
async function loadSlide(id: string): Promise<Slide | null> {
  const allKeys = await listSlideFiles(id);
  const marker = `${id}/${READY_MARKER}`;
  if (!allKeys.includes(marker)) {
    return null;
  }
  const keys = allKeys.filter((key) => key !== marker);

  const slide: Slide = {
    id,
    levels: [],
    extras: [],
    other: [],
    unreadable: [],
  };

  // Read all headers at the same time
  const files = await Promise.all(
    keys.map(async (key) => {
      try {
        const { header, pixelData } = await readHeader(key);
        return { ...summariseHeader(key, header), pixelData };
      } catch (error) {
        slide.unreadable.push({
          key,
          error: error instanceof Error ? error.message : String(error),
        });
        return null;
      }
    }),
  );

  // Sort each file into its group
  const volumes: FileInfo[] = [];
  for (const file of files) {
    if (file === null) {
      continue;
    }
    if (file.imageType === "VOLUME" && file.width && file.height) {
      volumes.push(file);
    } else if (EXTRA_TYPES.includes(file.imageType ?? "")) {
      slide.extras.push(file);
    } else {
      slide.other.push(file.key);
    }
  }

  // Widest level first: level 0 = full detail. Files of the same width are
  // sorted by name, so the same one is chosen every time
  volumes.sort(
    (a, b) => (b.width ?? 0) - (a.width ?? 0) || a.key.localeCompare(b.key),
  );
  // Keep one file per width. Several files can share a size (e.g. focal planes;
  // choosing between them isn't supported yet), but the viewer needs each
  // zoom level to be smaller than the one before
  for (const file of volumes) {
    if (file.width === slide.levels.at(-1)?.width) {
      slide.other.push(file.key);
    } else {
      slide.levels.push(file);
    }
  }
  return slide;
}

// Headers never change, so each slide is loaded once and then remembered
const cache = new Map<string, Promise<Slide | null>>();

export function getSlide(id: string): Promise<Slide | null> {
  let slide = cache.get(id);
  if (!slide) {
    slide = loadSlide(id);
    cache.set(id, slide);
    // Don't remember failures (e.g. storage was down), missing slides, or slides
    // with a file that couldn't be read (maybe a storage hiccup): try again next time.
    // The cost: a file that is really broken is read again on every request
    slide
      .then((result) => {
        if (!result || result.unreadable.length > 0) {
          cache.delete(id);
        }
      })
      .catch(() => cache.delete(id));
  }
  return slide;
}
