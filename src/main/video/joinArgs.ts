export type Join = { scenes: string[]; /** Each voice with its place in the whole video. */ voices: { file: string; at: number }[]; music: string | null; sounds: string | null; seconds: number; out: string };
/** Everything that FFmpeg is told: the scenes one after the other, the voice above the music, and all as loud as other videos are. */
export function joinArgs(list: string, { voices, music, sounds, seconds, out }: Omit<Join, 'scenes'>): string[] {
  const files = [...voices.map((v) => v.file), ...(sounds ? [sounds] : []), ...(music ? [music] : [])];
  const even = 'aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo';
  const parts: string[] = [];
  const ends: string[] = [];
  if (voices.length) {
    voices.forEach((v, i) => parts.push(`[${i + 1}:a]${even},adelay=${Math.round(v.at * 1000)}:all=1[v${i}]`));
    parts.push(`${voices.map((_v, i) => `[v${i}]`).join('')}amix=inputs=${voices.length}:normalize=0:duration=longest,highpass=f=70,apad${music ? ',asplit=2[voice][key]' : '[voice]'}`);
    ends.push('[voice]');
  }
  if (sounds) parts.push(`[${voices.length + 1}:a]${even},volume=-5dB[fx]`), ends.push('[fx]');
  if (music) {
    parts.push(`[${files.length}:a]${even},volume=-7dB[m]`);
    // The music steps back while somebody speaks.
    if (voices.length) parts.push('[m][key]sidechaincompress=threshold=0.02:ratio=5:attack=40:release=450[low]');
    ends.push(voices.length ? '[low]' : '[m]');
  }
  const base = ['-f', 'concat', '-safe', '0', '-i', list, ...files.flatMap((f) => ['-i', f])];
  const video = ['-map', '0:v:0', '-c:v', 'copy'];
  const last = ['-t', seconds.toFixed(3), '-map_metadata', '-1', '-movflags', '+faststart', out];
  if (!ends.length) return [...base, ...video, ...last];
  parts.push(`${ends.join('')}amix=inputs=${ends.length}:normalize=0:duration=longest,loudnorm=I=-15:TP=-1.5:LRA=11,aresample=48000[out]`);
  return [...base, '-filter_complex', parts.join(';'), ...video, '-map', '[out]', '-c:a', 'aac', '-b:a', '192k', ...last];
}
