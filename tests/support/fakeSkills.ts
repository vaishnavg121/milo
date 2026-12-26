import { createHash } from 'node:crypto';

const sha = (text: string) => createHash('sha1').update(`blob ${Buffer.byteLength(text)}\0`).update(text).digest('hex');
export const skillFile = (name: string, about: string, body = '# How\nDo it well.') => `---\nname: ${name}\ndescription: ${about}\n---\n\n${body}\n`;

/** skills.sh and GitHub as Milo reads them: what a search lists, and the files of each repository. */
export function fakeSkills(found: Record<string, { name: string; source: string; installs?: number }[]>, repos: Record<string, Record<string, string>>) {
  const asked: string[] = [];
  /** Files served differently from how they are listed. */
  const changed = new Map<string, string>();
  const answer = (url: string): { status: number; body: string } => {
    asked.push(url);
    const u = new URL(url);
    if (u.host === 'skills.sh') return { status: 200, body: JSON.stringify({ skills: (found[u.searchParams.get('q')!] || []).map((s) => ({ id: `${s.source}/${s.name}`, skillId: s.name, installs: 5000, ...s })) }) };
    const [, a, b, c, ...rest] = u.pathname.split('/').map(decodeURIComponent);
    if (u.host === 'api.github.com') {
      const files = repos[`${b}/${c}`];
      return files ? { status: 200, body: JSON.stringify({ tree: Object.entries(files).map(([path, text]) => ({ path, mode: '100644', type: 'blob', size: Buffer.byteLength(text), sha: sha(text) })) }) } : { status: 404, body: '{}' };
    }
    const file = repos[`${a}/${b}`]?.[rest.join('/')];
    return file === undefined ? { status: 404, body: '' } : { status: 200, body: changed.get(rest.join('/')) ?? file };
  };
  const fetch = async (url: string) => {
    const { status, body } = answer(url);
    return new Response(body, { status });
  };
  return { asked, changed, answer, fetch };
}
