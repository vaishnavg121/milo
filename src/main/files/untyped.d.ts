declare module 'utif2' {
  type Page = { width: number; height: number };
  const utif: { decode(file: ArrayBuffer): Page[]; decodeImage(file: ArrayBuffer, page: Page): void; toRGBA8(page: Page): Uint8Array };
  export default utif;
}
declare module 'heic-decode' {
  export default function decode(given: { buffer: Uint8Array }): Promise<{ width: number; height: number; data: Uint8ClampedArray }>;
}
declare module 'word-extractor' {
  type Doc = { getBody(): string; getFootnotes(): string; getEndnotes(): string; getAnnotations(): string; getTextboxes(options?: object): string };
  export default class WordExtractor {
    extract(source: Buffer | string): Promise<Doc>;
  }
}
declare module '@tesseract.js-data/eng' {
  const data: { code: string; gzip: boolean; langPath: string };
  export default data;
}
