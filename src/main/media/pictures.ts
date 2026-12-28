import { createCanvas, loadImage } from '@napi-rs/canvas';
import { CLOUDFLARE_MOST, PICTURE_UNITS, SHOWN_UNITS, type PictureService } from '../../shared/media';

export type Fetch = (url: string, init: RequestInit) => Promise<Response>;
export type Wish = { prompt: string; width: number; height: number; /** Pictures the model looks at, small enough for it. */ shown: Buffer[] };
/** Why a service made no picture. `limit`: nothing more today. `busy`: another try can work. `key`: it does not take the key. */
export class NoPicture extends Error {
  constructor(readonly why: 'limit' | 'busy' | 'key' | 'content' | 'other', message: string) {
    super(message);
  }
}
const CLOUDFLARE = 'https://api.cloudflare.com/client/v4/accounts';
export const PICTURE_MODEL = '@cf/black-forest-labs/flux-2-klein-4b';
const NVIDIA = 'https://ai.api.nvidia.com/v1/genai/black-forest-labs/flux.2-klein-4b';
const NVIDIA_SIZES = [768, 832, 896, 960, 1024, 1088, 1152, 1216, 1280, 1344];

/** A size that the model can make, with about a million pixels: less costs the same, and looks worse. */
export function sizeFor(service: PictureService, width: number, height: number): [number, number] {
  const grow = Math.sqrt((1024 * 1024) / (width * height));
  if (service === 'nvidia') {
    const near = (n: number) => NVIDIA_SIZES.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a));
    return [near(width * grow), near(height * grow)];
  }
  // Rounded down, so that it never counts as more than one million pixels.
  const fit = (n: number) => Math.min(1920, Math.max(256, Math.floor(n / 16) * 16));
  return [fit(width * grow), fit(height * grow)];
}
export const unitsFor = (width: number, height: number, shown = 0) => PICTURE_UNITS * Math.max(1, (width * height) / 1024 ** 2) + shown * (SHOWN_UNITS / 4);

async function told(answer: Response): Promise<{ codes: number[]; text: string }> {
  const raw = await answer.text().catch(() => '');
  try {
    const body = JSON.parse(raw) as { errors?: { code?: number; message?: string }[]; detail?: unknown; title?: string };
    return { codes: (body.errors || []).map((e) => Number(e.code)), text: String(body.errors?.map((e) => e.message).join(' ') || body.title || (typeof body.detail === 'string' ? body.detail : '')).slice(0, 300) };
  } catch {
    return { codes: [], text: '' };
  }
}
const bytes = (value: unknown) => {
  const data = typeof value === 'string' ? Buffer.from(value.replace(/^data:[^,]*,/, ''), 'base64') : null;
  if (!data?.length) throw new NoPicture('other', 'The service answered without a picture.');
  return data;
};

export async function askCloudflare(fetch: Fetch, key: string, account: string, wish: Wish, signal: AbortSignal): Promise<Buffer> {
  const form = new FormData();
  form.append('prompt', wish.prompt);
  form.append('width', String(wish.width));
  form.append('height', String(wish.height));
  wish.shown.forEach((data, i) => form.append(`input_image_${i}`, new Blob([new Uint8Array(data)], { type: 'image/png' }), `${i}.png`));
  // The boundary between the parts is part of the content type, so both come from the same place.
  const packed = new Response(form);
  const answer = await fetch(`${CLOUDFLARE}/${account}/ai/run/${PICTURE_MODEL}`, { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': packed.headers.get('content-type')! }, body: Buffer.from(await packed.arrayBuffer()), signal });
  if (!answer.ok) {
    const { codes, text } = await told(answer);
    if (codes.includes(3036)) throw new NoPicture('limit', 'Cloudflare’s free pictures for today are used up.');
    if (answer.status === 429 || answer.status >= 500 || answer.status === 408) throw new NoPicture('busy', 'Cloudflare is busy right now.');
    if (answer.status === 401 || (answer.status === 403 && !codes.length) || codes.some((c) => c === 10000 || c === 9106)) throw new NoPicture('key', 'Cloudflare does not accept the key. Connect it again in Settings > AI & Agents > Pictures, voice and video.');
    throw new NoPicture(/nsfw|safety|flagged|copyright/i.test(text) ? 'content' : 'other', `Cloudflare made no picture: ${text || answer.status}`);
  }
  const body = (await answer.json()) as { result?: { image?: string }; image?: string };
  return bytes(body.result?.image ?? body.image);
}

export async function askNvidia(fetch: Fetch, key: string, wish: Wish, signal: AbortSignal): Promise<Buffer> {
  // Its free service takes no pictures of one's own.
  if (wish.shown.length) throw new NoPicture('other', 'NVIDIA’s free service cannot look at pictures.');
  const answer = await fetch(NVIDIA, { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ prompt: wish.prompt, width: wish.width, height: wish.height, steps: 4, seed: 0 }), signal });
  if (!answer.ok) {
    if (answer.status === 402) throw new NoPicture('limit', 'NVIDIA’s free use is over for this key.');
    if (answer.status === 429 || answer.status >= 500) throw new NoPicture('busy', 'NVIDIA is busy, or its limit is reached for now.');
    if (answer.status === 401 || answer.status === 403) throw new NoPicture('key', 'NVIDIA does not accept the key.');
    throw new NoPicture('other', `NVIDIA made no picture: ${(await told(answer)).text || answer.status}`);
  }
  const made = ((await answer.json()) as { artifacts?: { base64?: string; finishReason?: string }[] }).artifacts?.[0];
  if (made?.finishReason === 'CONTENT_FILTERED') throw new NoPicture('content', 'NVIDIA does not make this picture. Describe it in another way.');
  if (made?.finishReason === 'ERROR') throw new NoPicture('busy', 'NVIDIA could not finish the picture.');
  return bytes(made?.base64);
}
/** Whether a service takes this key. Costs nothing. */
export async function checkKey(fetch: Fetch, service: PictureService, key: string, account: string) {
  const signal = AbortSignal.timeout(20_000);
  const headers = { authorization: `Bearer ${key}` };
  // NVIDIA looks at the key before it looks at the request, and an empty request makes no picture.
  const asked = service === 'cloudflare' ? fetch(`${CLOUDFLARE}/${account}/ai/models/search?per_page=1`, { headers, signal }) : fetch(NVIDIA, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: '{}', signal });
  const answer = await asked.catch(() => null);
  if (!answer) throw Error('Milo could not reach the service. Check your internet connection.');
  if (answer.ok || (service === 'nvidia' && [400, 422].includes(answer.status))) return;
  if (service === 'cloudflare') throw Error([400, 401, 403, 404].includes(answer.status) ? 'Cloudflare does not accept this. Check the account ID, and that the key has the permission “Workers AI”.' : `Cloudflare answered with an error (${answer.status}). Try again later.`);
  throw Error([401, 403].includes(answer.status) ? 'NVIDIA does not accept this key.' : `NVIDIA answered with an error (${answer.status}). Try again later.`);
}

export type PictureType = 'png' | 'jpeg' | 'webp';
/** Exactly this size and type. What is too much on the longer side is cut off evenly. */
export async function shape(data: Buffer, width: number, height: number, type: PictureType): Promise<Buffer> {
  const image = await loadImage(data).catch(() => null);
  if (!image?.width || !image.height) throw new NoPicture('other', 'The service sent something that is not a picture.');
  const canvas = createCanvas(width, height);
  const paint = canvas.getContext('2d');
  paint.imageSmoothingEnabled = true;
  paint.imageSmoothingQuality = 'high';
  const scale = Math.max(width / image.width, height / image.height);
  const [w, h] = [image.width * scale, image.height * scale];
  paint.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
  return type === 'png' ? canvas.toBuffer('image/png') : type === 'webp' ? canvas.toBuffer('image/webp', 88) : canvas.toBuffer('image/jpeg', 90);
}
/** Small enough to show to a model or an agent. */
export async function small(data: Buffer, most: number, type: PictureType = 'png') {
  const image = await loadImage(data).catch(() => null);
  if (!image?.width || !image.height || image.width * image.height > 60_000_000) throw Error('This picture cannot be opened.');
  const scale = Math.min(1, most / Math.max(image.width, image.height));
  return shape(data, Math.max(1, Math.round(image.width * scale)), Math.max(1, Math.round(image.height * scale)), type);
}
export const roomFor = (used: number, units: number) => used + units <= CLOUDFLARE_MOST;
