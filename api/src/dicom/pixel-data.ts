// Find the byte where a DICOM file's Pixel Data starts.
// dcmjs gives us the header's values, but not their byte positions, so we walk
// the elements ourselves: read a label (tag, type, length), jump over the value.
// All numbers below are fixed by the DICOM standard:
// Part 5 sections 7.1 (labels) and 7.5 (sequences), Part 10 section 7.1 (file start)

const FIRST_LABEL = 132; // after the 128-byte preamble and "DICM"
const META_GROUP = 0x0002; // the file meta information, always with types
export const ITEM_GROUP = 0xfffe; // items and end markers, never with types
export const ITEM = 0xe000; // (FFFE,E000) starts an item
const ITEM_END = 0xe00d; // (FFFE,E00D) ends an item
export const SEQUENCE_END = 0xe0dd; // (FFFE,E0DD) ends a sequence
const PIXEL_DATA = { group: 0x7fe0, element: 0x0010 }; // (7FE0,0010)
const UNDEFINED_LENGTH = 0xffffffff; // "length not written, look for the end marker"
const IMPLICIT_VR = "1.2.840.10008.1.2"; // the only transfer syntax without types in labels

// Types whose length takes 4 bytes instead of 2 (Part 5, section 7.1.2)
const LONG_TYPES = new Set([
  "OB",
  "OD",
  "OF",
  "OL",
  "OV",
  "OW",
  "SQ",
  "SV",
  "UC",
  "UN",
  "UR",
  "UT",
  "UV",
]);

export type PixelData = {
  start: number; // the byte where the pixel data's value begins
  length: number | null; // its size in bytes, or null when compressed (stored item by item)
};

export function findPixelData(
  bytes: Uint8Array,
  transferSyntaxUID: string,
): PixelData {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const explicitTypes = transferSyntaxUID !== IMPLICIT_VR;

  // Read the label at a byte position: which tag, how long, where the value starts
  function readLabel(at: number) {
    const group = view.getUint16(at, true);
    const element = view.getUint16(at + 2, true);
    // Items and end markers (group FFFE) never have a type; the file meta (group 0002) always has one
    if (group !== ITEM_GROUP && (explicitTypes || group === META_GROUP)) {
      const type = String.fromCharCode(
        view.getUint8(at + 4),
        view.getUint8(at + 5),
      );
      if (LONG_TYPES.has(type)) {
        return {
          group,
          element,
          length: view.getUint32(at + 8, true),
          valueStart: at + 12,
        };
      }
      return {
        group,
        element,
        length: view.getUint16(at + 6, true),
        valueStart: at + 8,
      };
    }
    return {
      group,
      element,
      length: view.getUint32(at + 4, true),
      valueStart: at + 8,
    };
  }

  // A value without a written length: walk inside it until its end marker
  // (FFFE,E00D ends an item, FFFE,E0DD ends a sequence)
  function skipToEndMarker(at: number): number {
    while (true) {
      const label = readLabel(at);
      if (
        label.group === ITEM_GROUP &&
        (label.element === ITEM_END || label.element === SEQUENCE_END)
      ) {
        return label.valueStart;
      }
      at =
        label.length === UNDEFINED_LENGTH
          ? skipToEndMarker(label.valueStart)
          : label.valueStart + label.length;
    }
  }

  let position = FIRST_LABEL; // after the 128-byte preamble and "DICM"
  while (true) {
    const label = readLabel(position);
    if (
      label.group === PIXEL_DATA.group &&
      label.element === PIXEL_DATA.element
    ) {
      return {
        start: label.valueStart,
        length: label.length === UNDEFINED_LENGTH ? null : label.length,
      };
    }
    position =
      label.length === UNDEFINED_LENGTH
        ? skipToEndMarker(label.valueStart)
        : label.valueStart + label.length;
  }
}
