import type { Line } from '../video/words';

/** Captions and titles as a file that FFmpeg draws over the film (ASS). The letters are resources/captions.ttf. */
export const stamp = (s: number) => {
  const c = Math.max(0, Math.round(s * 100));
  return `${Math.floor(c / 360000)}:${String(Math.floor(c / 6000) % 60).padStart(2, '0')}:${String(Math.floor(c / 100) % 60).padStart(2, '0')}.${String(c % 100).padStart(2, '0')}`;
};
/** Nothing in a word may be read as an order: braces and backslashes are those of the format. */
export const safe = (t: string) => t.replace(/[{}]/g, '').replace(/\\/g, '/').replace(/\s+/g, ' ').trim();
const KEY = '&H5AD7FF&', WHITE = '&HFFFFFF&';
export function overlay({ width, height, lines, titles, seconds }: { width: number; height: number; lines: Line[]; titles: { from: number; to: number; text: string }[]; seconds: number }): string {
  const tall = height > width * 1.2;
  const size = Math.round(Math.min(width * (tall ? 0.076 : 0.05), height * 0.09));
  const side = Math.round(width * 0.07);
  // An upright film has the buttons of the apps in its lower third.
  const low = Math.round(height * (tall ? 0.29 : 0.075));
  const style = (name: string, points: number, align: number, up: number) => `Style: ${name},Milo Captions,${points},&H00FFFFFF,&H00FFFFFF,&H00201810,&H64000000,0,0,0,0,100,100,0,0,1,${Math.max(2, Math.round(points * 0.105))},0,${align},${side},${side},${up},1`;
  const events: string[] = [];
  for (const l of lines) for (const [i, w] of l.words.entries()) {
    const from = i ? w.from : l.from, to = Math.min(seconds, l.words[i + 1]?.from ?? l.to);
    if (to - from < 0.01) continue;
    const words = l.words.map((x, k) => (k === i ? `{\\c${KEY}}${safe(x.text)}{\\c${WHITE}}` : safe(x.text))).join(' ');
    events.push(`Dialogue: 0,${stamp(from)},${stamp(to)},C,,0,0,0,,${words}`);
  }
  for (const t of titles) events.push(`Dialogue: 1,${stamp(t.from)},${stamp(Math.min(seconds, t.to))},T,,0,0,0,,{\\fad(220,180)}${safe(t.text)}`);
  return `[Script Info]
ScriptType: v4.00+
PlayResX: ${width}
PlayResY: ${height}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
${style('C', size, 2, low)}
${style('T', Math.round(size * 1.3), 8, Math.round(height * (tall ? 0.13 : 0.08)))}

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${events.join('\n')}
`;
}
