// The OpenJPEG decoder ships without TypeScript descriptions, so we describe
// the few parts we use. Emscripten builds it: one factory that loads the WebAssembly
declare module "@cornerstonejs/codec-openjpeg/wasmjs" {
  interface J2KDecoder {
    getEncodedBuffer(length: number): Uint8Array; // where to put the compressed bytes
    decode(): void;
    getFrameInfo(): {
      width: number;
      height: number;
      componentCount: number;
      bitsPerSample: number;
    };
    getDecodedBuffer(): Uint8Array; // the decoded pixels
    delete(): void; // free the WebAssembly memory
  }
  export interface OpenJpeg {
    J2KDecoder: new () => J2KDecoder;
  }
  const loadOpenJpeg: (options?: {
    print?: (text: string) => void;
    printErr?: (text: string) => void;
  }) => Promise<OpenJpeg>;
  export default loadOpenJpeg;
}
