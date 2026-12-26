import { createWorker, type Worker } from 'tesseract.js';
import english from '@tesseract.js-data/eng';

/** Words in pictures, read on this computer. Only English is included. */
export async function wordsIn(pictures: Buffer[], until = Infinity): Promise<string[]> {
  let worker: Worker | null = null;
  const out: string[] = [];
  try {
    worker = await createWorker(english.code, 1, { langPath: english.langPath, gzip: english.gzip, cacheMethod: 'none', logger: () => {}, errorHandler: () => {} });
    for (const picture of pictures) {
      if (Date.now() > until) break;
      const { data } = await worker.recognize(picture);
      // Photos without text give a few letters by chance.
      out.push(data.confidence >= 45 && data.text.replace(/[^\p{L}\p{N}]/gu, '').length >= 3 ? data.text.trim() : '');
    }
  } finally {
    await worker?.terminate().catch(() => {});
  }
  return out;
}
