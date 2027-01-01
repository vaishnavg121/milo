import type { CutFile, CutPlan, CutShape } from '../../shared/cuts';
import type { Piece } from './plan';

/** What FFmpeg is told: only plain media files are opened, never a list or a script behind the name of one. */
const FORMATS = 'wav,mp3,ogg,flac,aac,mov,matroska,avi';
export const opened = (file: string, before: string[] = []) => [...before, '-protocol_whitelist', 'file', '-format_whitelist', FORMATS, '-i', file];
const n = (x: number) => String(Math.round(x * 10_000) / 10_000);
const even = (x: number) => Math.max(2, Math.round(x / 2) * 2);
export type Frame = { width: number; height: number; rate: number };
/** The size and the pictures per second of the result: those of the first film, unless another shape is wanted. */
export function frameOf(files: CutFile[], shape: CutShape): Frame | null {
  const v = files.find((f) => f.video)?.video;
  if (!v) return null;
  const rate = [24, 25, 30, 50, 60].find((r) => Math.abs(r - v.rate) < 0.6) ?? 30;
  if (shape === 'tall') return { width: 1080, height: 1920, rate };
  if (shape === 'wide') return { width: 1920, height: 1080, rate };
  if (shape === 'square') return { width: 1080, height: 1080, rate };
  const k = Math.min(1, 1920 / Math.max(v.width, v.height));
  return { width: even(v.width * k), height: even(v.height * k), rate };
}
/** How many pictures a piece has in the result, so that picture and sound have exactly one length. */
export const framesOf = (p: Piece, speed: number, rate: number) => Math.max(1, Math.round(((p.to - p.from) / speed) * rate));

/** `after`: what is done to the finished picture, such as its colours. `near`: how much closer than the frame it is shown. */
export function pieceArgs(p: Piece, f: CutFile, file: string, plan: CutPlan, frame: Frame | null, out: string, { after = '', near = 0, high, joins = [false, false] }: { after?: string; near?: number; high?: number; /** The sound goes on before and behind it. */ joins?: [before: boolean, behind: boolean] } = {}): string[] {
  const long = frame ? framesOf(p, plan.speed, frame.rate) / frame.rate : (p.to - p.from) / plan.speed;
  const pace = plan.speed === 1 ? '' : `,atempo=${n(Math.min(100, Math.max(0.5, plan.speed)))}`;
  const heard = `aresample=48000:async=1:first_pts=0,aformat=sample_fmts=fltp:channel_layouts=stereo${pace},apad,atrim=end=${n(long)}${joins[0] ? '' : ',afade=t=in:d=0.02'}${joins[1] ? '' : `,afade=t=out:st=${n(Math.max(0, long - 0.025))}:d=0.025`}`;
  const input = [...opened(file, p.from > 0 ? ['-ss', n(p.from)] : []), ...(f.sound ? [] : ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo'])];
  const sound = `[${f.sound ? '0:a:0' : '1:a'}]${heard}[a]`;
  if (!frame) return [...input, '-filter_complex', sound, '-map', '[a]', '-c:a', 'pcm_s16le', out];
  const { width: W, height: H, rate } = frame;
  if (!f.video) return [...input, '-f', 'lavfi', '-i', `color=c=0x101312:s=${W}x${H}:r=${rate}`, '-filter_complex', sound, '-map', `${f.sound ? 1 : 2}:v`, '-map', '[a]', '-frames:v', String(Math.round(long * rate)), ...middle(out)];
  const light = f.video.hdr ? 'zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,' : '';
  const zoom = (p.close ? 1.18 : 1) + near;
  const [w, h] = [even(W * zoom), even(H * zoom)];
  const cover = `scale=${w}:${h}:force_original_aspect_ratio=increase:flags=lanczos,crop=${W}:${H}:(iw-ow)*${n(plan.focus)}:${high === undefined ? `(ih-oh)/${p.close ? 3 : 2}` : `(ih-oh)*${n(high)}`}`;
  const seen = `[0:v:0]${light}setpts=(PTS-STARTPTS)/${n(plan.speed)},fps=${rate},tpad=stop_mode=clone:stop=-1,`;
  const picture = plan.whole
    ? `${seen}split[x][y];[x]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},scale=${even(W / 12)}:${even(H / 12)},gblur=sigma=6,scale=${W}:${H},eq=brightness=-0.12[g];[y]scale=${w}:${h}:force_original_aspect_ratio=decrease:flags=lanczos[z];[g][z]overlay=(W-w)/2:(H-h)/2`
    : seen + cover;
  return [...input, '-filter_complex', `${picture}${after ? `,${after}` : ''},setsar=1,format=yuv420p[v];${sound}`, '-map', '[v]', '-map', '[a]', '-frames:v', String(Math.round(long * rate)), ...middle(out)];
}
const middle = (out: string) => ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '14', '-threads', '4', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:a', 'pcm_s16le', out];

export function finishArgs({ list, mix, louder, seconds, picture, overlay, out }: { list: string; mix: string; louder: number; seconds: number; picture: boolean; overlay: string | null; out: string }): string[] {
  const loud = `volume=${louder.toFixed(2)}dB,aresample=192000,alimiter=limit=0.82:attack=3:release=60:level=0,aresample=48000`;
  if (!picture) return ['-i', mix, '-af', loud, '-t', n(seconds), '-map_metadata', '-1', ...(/\.mp3$/i.test(out) ? ['-c:a', 'libmp3lame', '-q:a', '2'] : []), out];
  return [
    '-f', 'concat', '-safe', '0', '-i', list, '-i', mix, '-map', '0:v:0', '-map', '1:a:0', ...(overlay ? ['-vf', `ass=${overlay}:fontsdir=letters`] : []), '-af', loud,
    '-c:v', 'libx264', '-preset', 'faster', '-crf', '19', '-threads', '6', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:a', 'aac', '-b:a', '192k',
    '-t', n(seconds), '-map_metadata', '-1', '-movflags', '+faststart', out,
  ];
}
