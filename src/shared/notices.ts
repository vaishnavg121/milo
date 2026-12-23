/** Milo's own words about a turn, kept apart from what the agent wrote. */
export type TurnNotice = { tone: 'stopped' | 'interrupted' | 'error'; title: string; text: string };

/**
 * A saved message ends with a line in italics when its turn did not end normally, for example
 * "_Stopped by you._". Split it off, so the conversation can show it as a note from Milo.
 * `failed`: the turn failed, so any last line in italics is Milo's explanation.
 */
export function splitNotice(content: string, failed: boolean): { body: string; notice: TurnNotice | null } {
  const at = content.lastIndexOf('\n\n_');
  const last = (at < 0 ? content : content.slice(at + 2)).trimEnd();
  if (!last.startsWith('_') || !last.endsWith('_') || last.length < 3) return { body: content, notice: null };
  const text = last.slice(1, -1);
  const body = at < 0 ? '' : content.slice(0, at);
  if (text.startsWith('Stopped by you.')) return { body, notice: { tone: 'stopped', title: 'Stopped by you.', text: text.slice(15).trim() } };
  if (text.startsWith('Interrupted: ')) return { body, notice: { tone: 'interrupted', title: 'Interrupted turn', text: text.slice(13) } };
  if (!failed && !/^Stopped because/.test(text)) return { body: content, notice: null };
  const colon = text.indexOf(': ');
  return colon > 0 && colon < 80
    ? { body, notice: { tone: 'error', title: text.slice(0, colon), text: text.slice(colon + 2) } }
    : { body, notice: { tone: failed ? 'error' : 'stopped', title: failed ? 'The turn failed' : 'Stopped', text } };
}
