import type { VideoMix } from '../../shared/videos';
export type Join = { /** Changes of the person: loudness in decibels, and how fast it is spoken. */ mix?: VideoMix; scenes: string[]; /** Each voice with its place in the whole video. */ voices: { file: string; at: number }[]; music: string | null; sounds: string | null; seconds: number; out: string };
/** `own`: a recording of the user. It stays as it is, gets one even loudness, or is made clear with less noise. */
export type Mix = Pick<Join, 'voices' | 'music' | 'sounds' | 'seconds' | 'mix'> & { own?: 'same' | 'even' | 'clean' };
/** How loud a finished video is, as other videos are. */
const LOUD = -14.5;
const EVEN = 'aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo';
/** A clearer voice, whichever voice it is: no rumble, less boxiness, a little more edge without sharp s sounds, and evenly loud. */
const VOICE = 'highpass=f=80,loudnorm=I=-18:TP=-2:LRA=7,aresample=48000,equalizer=f=250:t=q:w=1:g=-2,equalizer=f=3500:t=q:w=1:g=2,deesser=i=0.3,acompressor=threshold=0.1:ratio=2.5:attack=8:release=120:makeup=1.4';
/** Voice, music and effects in one file that is not finished: how loud it is gets measured first. Null when there is nothing to hear. */
/** Less of the steady noise behind a voice: a fan, a street, a cheap microphone. */
const QUIET = 'afftdn=nr=14:nf=-45:tn=1,';
export function mixArgs({ voices, music, sounds, seconds, mix = {}, own }: Mix, out: string): string[] | null {
  const files = [...voices.map((v) => v.file), ...(sounds ? [sounds] : []), ...(music ? [music] : [])];
  if (!files.length) return null;
  const parts: string[] = [];
  const ends: string[] = [];
  const pace = mix.speed && mix.speed !== 1 ? `,atempo=${mix.speed}` : '';
  const more = (db = 0) => (db ? `,volume=${db}dB` : '');
  if (voices.length) {
    voices.forEach((v, i) => parts.push(`[${i}:a]${EVEN}${pace},adelay=${Math.round(v.at * 1000)}:all=1[v${i}]`));
    parts.push(`${voices.map((_v, i) => `[v${i}]`).join('')}amix=inputs=${voices.length}:normalize=0:duration=longest${own === 'same' ? '' : own === 'even' ? ',loudnorm=I=-18:TP=-2:LRA=11,aresample=48000' : `,${own === 'clean' ? QUIET : ''}${VOICE}`}${more(mix.voice)},aformat=channel_layouts=stereo,apad${music ? ',asplit=2[voice][key]' : '[voice]'}`);
    ends.push('[voice]');
  }
  if (sounds) parts.push(`[${voices.length}:a]${EVEN},volume=${-6 + (mix.effects ?? 0)}dB[fx]`), ends.push('[fx]');
  if (music) {
    // Every tune is brought to the same loudness first, and leaves room where words are understood.
    parts.push(`[${files.length - 1}:a]${EVEN},loudnorm=I=-16:TP=-2,aresample=48000,highpass=f=45${voices.length ? ',equalizer=f=2200:t=q:w=0.8:g=-5' : ''},volume=${(voices.length ? -10 : -3) + (mix.music ?? 0)}dB[m]`);
    // The music steps back softly while somebody speaks, and comes back slowly.
    if (voices.length) parts.push('[m][key]sidechaincompress=threshold=0.02:ratio=3:attack=120:release=700:knee=6[low]');
    ends.push(voices.length ? '[low]' : '[m]');
  }
  parts.push(`${ends.join('')}amix=inputs=${ends.length}:normalize=0:duration=longest,apad[out]`);
  return [...files.flatMap((f) => ['-i', f]), '-filter_complex', parts.join(';'), '-map', '[out]', '-t', seconds.toFixed(3), '-c:a', 'pcm_f32le', '-f', 'wav', out];
}
export const measureArgs = (mix: string): string[] => ['-i', mix, '-af', 'loudnorm=print_format=json', '-f', 'null', '-'];
/** The one change of loudness for the whole mix, read from what FFmpeg measured. */
export function gain(said: string): number {
  const loud = Number(/"input_i"\s*:\s*"(-?[\d.]+)"/.exec(said)?.[1]);
  return Number.isFinite(loud) && loud > -60 ? Math.max(-20, Math.min(24, LOUD - loud)) : 0;
}
/** The scenes one after the other, with the finished sound. */
export function joinArgs(list: string, { mix, louder = 0, seconds, out }: { mix: string | null; louder?: number; seconds: number; out: string }): string[] {
  return [
    '-f', 'concat', '-safe', '0', '-i', list, ...(mix ? ['-i', mix] : []), '-map', '0:v:0', '-c:v', 'copy',
    ...(mix ? ['-map', '1:a:0', '-af', `volume=${louder.toFixed(2)}dB,aresample=192000,alimiter=limit=0.82:attack=3:release=60:level=0,aresample=48000`, '-c:a', 'aac', '-b:a', '192k'] : []),
    '-t', seconds.toFixed(3), '-map_metadata', '-1', '-movflags', '+faststart', out,
  ];
}
