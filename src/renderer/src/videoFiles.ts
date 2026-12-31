import { useEffect, useState } from 'react';
import { onPhone } from './device';
import { request } from './state';

const kept = new Map<string, Promise<string>>();
async function whole(read: (at: number) => Promise<{ base64: string; next: number | null }>, type: string) {
  const parts: Uint8Array<ArrayBuffer>[] = [];
  for (let at: number | null = 0; at !== null; ) {
    const part = await read(at);
    parts.push(Uint8Array.from(atob(part.base64), (c) => c.charCodeAt(0)));
    at = part.next;
  }
  return URL.createObjectURL(new Blob(parts, { type }));
}
/** Where the page finds the picture of a scene, or the film. The computer has them beside it; a phone fetches them once. */
export function useVideoFile(id: string, scene: string | undefined, revision: number): string | undefined {
  const key = `${id}/${scene || 'film'}/${revision}`;
  const [here, setHere] = useState<{ key: string; url: string } | null>(null);
  useEffect(() => {
    if (!onPhone || !revision) return;
    let live = true;
    let coming = kept.get(key);
    if (!coming) {
      coming = whole((at) => request('videos.file', { id, at, ...(scene && { scene }) }), scene ? 'image/jpeg' : 'video/mp4');
      kept.set(key, coming);
      coming.catch(() => kept.delete(key));
    }
    void coming.then((url) => live && setHere({ key, url }), () => {});
    return () => void (live = false);
  }, [key]);
  if (!onPhone) return scene ? `/videos/${id}/${scene}?still=${revision}` : `/videos/${id}/film?rev=${revision}`;
  return here?.key === key ? here.url : undefined;
}

/** The same for a recording that was cut. */
export function useCutFile(id: string, sound: boolean, revision: number): string | undefined {
  const [here, setHere] = useState<{ key: string; url: string } | null>(null);
  const key = `${id}/${revision}`;
  useEffect(() => {
    if (!onPhone || !revision) return;
    let live = true;
    const name = `cut/${key}`;
    let coming = kept.get(name);
    if (!coming) {
      coming = whole((at) => request('cuts.file', { id, at }), sound ? 'audio/mpeg' : 'video/mp4');
      kept.set(name, coming);
      coming.catch(() => kept.delete(name));
    }
    void coming.then((url) => live && setHere({ key, url }), () => {});
    return () => void (live = false);
  }, [key]);
  return onPhone ? (here?.key === key ? here.url : undefined) : `/cuts/${id}?rev=${revision}`;
}

/** A picture that the user picks on the phone. */
export function pickPictures(accept = 'image/png,image/jpeg,image/webp'): Promise<File[]> {
  return new Promise((done) => {
    const input = document.createElement('input');
    Object.assign(input, { type: 'file', accept, multiple: true });
    input.addEventListener('cancel', () => done([]));
    input.addEventListener('change', () => done([...(input.files || [])]));
    input.click();
  });
}
export const asBase64 = (file: Blob) =>
  new Promise<string>((done, failed) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result).split(',')[1] || '');
    reader.onerror = () => failed(new Error('This picture could not be read.'));
    reader.readAsDataURL(file);
  });
