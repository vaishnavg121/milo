/** A picture that belongs to a document: a page of it, or one that stands in it. */
export type Picture = { name: string; data: Buffer };
export type FileReading = {
  /** What the file says, as Markdown or plain text. Empty for a picture. */
  text: string;
  pictures: Picture[];
  /** One line about the file: "12 pages", "3 sheets". */
  about: string;
  /** Pages without words of their own: scans. Their pictures are in `pictures`. */
  scanned?: boolean;
  /** A program. Its text is what can be seen of it without starting it. */
  program?: true;
  /** The picture itself, turned into a type that every agent can open, or made smaller. */
  image?: { data: Buffer; mime: 'image/png' | 'image/jpeg' };
};
/** Longer texts are cut, and say so. */
export const MAX_TEXT = 8_000_000;
/** Pictures inside a document that Milo keeps, and the smallest one worth keeping. */
export const MOST_PICTURES = 60;
export const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
