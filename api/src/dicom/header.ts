import dcmjs from "dcmjs";
import { readRange } from "../storage/s3.js";
import { findPixelData, type PixelData } from "./pixel-data.js";

// (7FE0,0010) Pixel Data: where the header ends and the tiles start
const PIXEL_DATA = "7FE00010";
const FIRST_READ = 64 * 1024; // 64 KB: enough for most headers
const MAX_READ = 16 * 1024 * 1024; // 16 MB: give up beyond this

// A DICOM header with readable field names, e.g. header.ImageType
// dcmjs doesn't describe its objects for TypeScript, so the fields are untyped ("any")
// summariseHeader() below turns them into a clear, typed shape
export type Header = Record<string, any>;

// Read a DICOM header from S3 without downloading the whole file
// Start with the first 64 KB. If the header doesn't fit, read 4x more and try again
export async function readHeader(
  key: string,
): Promise<{ header: Header; pixelData: PixelData | null }> {
  let size = FIRST_READ;

  while (true) {
    const { bytes, totalSize } = await readRange(key, 0, size - 1);
    const wholeFile = bytes.length >= totalSize;

    try {
      const buffer = bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength,
      );
      const message = dcmjs.data.DicomMessage.readFile(buffer, {
        untilTag: PIXEL_DATA,
      });
      if (PIXEL_DATA in message.dict || wholeFile) {
        const { naturalizeDataset } = dcmjs.data.DicomMetaDictionary;
        // meta = the file's first part (e.g. Transfer Syntax), dict = the main header
        const header = {
          ...naturalizeDataset(message.meta),
          ...naturalizeDataset(message.dict),
        };
        // null for files without pixel data, e.g. DICOMDIR
        const pixelData =
          PIXEL_DATA in message.dict
            ? findPixelData(bytes, header.TransferSyntaxUID)
            : null;
        return { header, pixelData };
      }
    } catch {
      if (wholeFile) {
        throw new Error(`${key} is not a readable DICOM file`);
      }
    }

    if (size >= MAX_READ) {
      throw new Error(`the header of ${key} is larger than ${MAX_READ} bytes`);
    }
    size *= 4;
  }
}

// Compression codes (Transfer Syntax UIDs) from DICOM Part 6
const COMPRESSION: Record<string, string> = {
  "1.2.840.10008.1.2": "uncompressed", // Implicit VR Little Endian
  "1.2.840.10008.1.2.1": "uncompressed", // Explicit VR Little Endian
  "1.2.840.10008.1.2.4.50": "jpeg", // JPEG Baseline
  "1.2.840.10008.1.2.4.90": "jpeg2000", // JPEG 2000, lossless
  "1.2.840.10008.1.2.4.91": "jpeg2000", // JPEG 2000
};

// A sequence with one item may come back as a list or as the item itself
export function firstItem(value: any) {
  return Array.isArray(value) ? value[0] : value;
}

// A number, or null when the field is missing
function toNumber(value: any): number | null {
  return value === undefined || value === null ? null : Number(value);
}

// The facts the viewer needs from one file's header
export function summariseHeader(key: string, header: Header) {
  const imageType = header.ImageType;
  const shared = firstItem(header.SharedFunctionalGroupsSequence);
  const measures = firstItem(shared?.PixelMeasuresSequence);
  const spacing = measures?.PixelSpacing;

  return {
    key,
    imageType: Array.isArray(imageType) ? (imageType[2] ?? null) : null,
    width: toNumber(header.TotalPixelMatrixColumns),
    height: toNumber(header.TotalPixelMatrixRows),
    tileWidth: toNumber(header.Columns),
    tileHeight: toNumber(header.Rows),
    frames: toNumber(header.NumberOfFrames),
    compression:
      COMPRESSION[header.TransferSyntaxUID] ??
      `unknown (${header.TransferSyntaxUID})`,
    photometric: header.PhotometricInterpretation ?? null,
    bitsAllocated: toNumber(header.BitsAllocated),
    planarConfiguration: toNumber(header.PlanarConfiguration),
    tiling: header.DimensionOrganizationType ?? null,
    pixelSpacingMm: toNumber(Array.isArray(spacing) ? spacing[0] : spacing),
  };
}
