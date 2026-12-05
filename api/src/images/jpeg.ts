import loadOpenJpeg, {
  type OpenJpeg,
} from "@cornerstonejs/codec-openjpeg/wasmjs";
import sharp from "sharp";

// Browsers show JPEG, but not JPEG 2000 or raw pixels, so those are converted
const JPEG_QUALITY = 90; // high enough that pathologists see no difference

// How the pixels of one level are stored, as the header says
export type TileFormat = {
  compression: string; // "jpeg", "jpeg2000" or "uncompressed"
  photometric: string | null; // the colour model, e.g. "RGB"
  bitsAllocated: number | null; // bits per colour value, e.g. 8
  planarConfiguration: number | null; // 1 = all reds first, then greens, then blues
  tileWidth: number | null;
  tileHeight: number | null;
};

// Raw pixel colour models we can hand to sharp, and how many values each pixel has
const RAW_CHANNELS: Record<string, 1 | 3> = { RGB: 3, MONOCHROME2: 1 };

// Can tiles in this format be shown in the browser (after converting)?
export function canShow(format: TileFormat): boolean {
  if (format.compression === "jpeg" || format.compression === "jpeg2000") {
    return true;
  }
  // Raw pixels: sharp needs 8 bits per value, with each pixel's colours side by side
  return (
    format.compression === "uncompressed" &&
    RAW_CHANNELS[format.photometric ?? ""] !== undefined &&
    format.bitsAllocated === 8 &&
    format.planarConfiguration !== 1
  );
}

// Turn one frame into JPEG bytes. JPEG frames are passed on unchanged
export async function toJpeg(
  frame: Uint8Array,
  format: TileFormat,
): Promise<Uint8Array> {
  if (format.compression === "jpeg") {
    return frame;
  }
  const image =
    format.compression === "jpeg2000"
      ? await decodeJpeg2000(frame)
      : {
          pixels: frame,
          width: format.tileWidth ?? 0,
          height: format.tileHeight ?? 0,
          channels: RAW_CHANNELS[format.photometric ?? ""] ?? 3,
        };
  return sharp(image.pixels, {
    raw: { width: image.width, height: image.height, channels: image.channels },
  })
    .jpeg({ quality: JPEG_QUALITY })
    .toBuffer();
}

// OpenJPEG, the reference JPEG 2000 decoder, compiled to WebAssembly.
// Loaded once, when first needed. It prints progress for every tile, so we silence it
let openjpeg: Promise<OpenJpeg> | undefined;

async function decodeJpeg2000(frame: Uint8Array) {
  openjpeg ??= loadOpenJpeg({ print: () => {}, printErr: () => {} });
  const decoder = new (await openjpeg).J2KDecoder();
  try {
    decoder.getEncodedBuffer(frame.length).set(frame);
    decoder.decode();
    const info = decoder.getFrameInfo();
    if (
      info.bitsPerSample !== 8 ||
      (info.componentCount !== 1 && info.componentCount !== 3)
    ) {
      throw new Error(
        `JPEG 2000 with ${info.componentCount} channels of ${info.bitsPerSample} bits is not supported`,
      );
    }
    return {
      // Copy the pixels out: the decoder's memory is freed below
      pixels: Buffer.from(decoder.getDecodedBuffer()),
      width: info.width,
      height: info.height,
      channels: info.componentCount as 1 | 3,
    };
  } finally {
    decoder.delete();
  }
}
