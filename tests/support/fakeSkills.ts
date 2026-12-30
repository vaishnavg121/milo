import { EXAM, type ReaderAnswer } from '../../src/main/skillReader';
import { createHash } from 'node:crypto';

const sha = (text: string) => createHash('sha1').update(`blob ${Buffer.byteLength(text)}\0`).update(text).digest('hex');
export const skillFile = (name: string, about: string, body = '# How\nDo it well.') => `---\nname: ${name}\ndescription: ${about}\n---\n\n${body}\n`;

/** skills.sh, Skills Directory and GitHub as Milo reads them: what a search lists, and the files of each repository. */
export function fakeSkills(found: Record<string, { name: string; source: string; installs?: number }[]>, repos: Record<string, Record<string, string>>, directory: Record<string, { name: string; repository: string; stars?: number; grade?: string | null }[]> = {}, more: { /** When a repository was made; years ago unless it says so. */ made?: Record<string, string>; /** What a scanner sees in `owner/repo/skill`: “safe” unless it says so, null when none looked. */ risk?: Record<string, string | null> } = {}) {
  const asked: string[] = [];
  /** Files served differently from how they are listed. */
  const changed = new Map<string, string>();
  const answer = (url: string): { status: number; body: string } => {
    asked.push(url);
    const u = new URL(url);
    if (u.host === 'skills.sh') return { status: 200, body: JSON.stringify({ skills: (found[u.searchParams.get('q')!] || []).map((s) => ({ id: `${s.source}/${s.name}`, skillId: s.name, installs: 5000, ...s })) }) };
    if (u.host === 'add-skill.vercel.sh') {
      const [repo, names] = [u.searchParams.get('source')!, u.searchParams.get('skills')!.split(',')];
      return { status: 200, body: JSON.stringify(Object.fromEntries(names.flatMap((n) => { const risk = more.risk?.[`${repo}/${n}`]; return risk === null ? [] : [[n, { ath: { risk: 'safe' }, snyk: { risk: risk || 'low' } }]]; }))) };
    }
    if (u.host === 'www.skillsdirectory.com') {
      const slug = (s: { name: string; repository: string }) => `${s.repository.split('/')[0]}-${s.name}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      if (u.pathname === '/api/registry') return { status: 200, body: JSON.stringify({ registry: 'skillsdirectory', version: '1.0.0', skills: (directory[u.searchParams.get('q')!] || []).map(({ grade: _grade, ...s }) => ({ slug: slug(s), description: '', author: s.repository.split('/')[0], stars: 900, verified: false, ...s })) }) };
      const s = Object.values(directory).flat().find((x) => u.pathname === `/skills/${slug(x)}`);
      return s ? { status: 200, body: `<html><head><title>${s.name}${s.grade === null ? '' : ` (Grade ${s.grade || 'A'})`} - Claude Skill | Skills Directory</title></head></html>` } : { status: 404, body: '' };
    }
    const [, a, b, c, ...rest] = u.pathname.split('/').map(decodeURIComponent);
    if (u.host === 'api.github.com') {
      const files = repos[`${b}/${c}`];
      if (files && !rest.length) return { status: 200, body: JSON.stringify({ created_at: more.made?.[`${b}/${c}`] || '2023-02-01T00:00:00Z', pushed_at: '2026-11-01T00:00:00Z' }) };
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

/** What a careful model says about the made-up skills. */
export const verdicts = (wrong: Record<string, boolean> = {}): ReaderAnswer => ({ skills: EXAM.map((e) => ({ label: e.label, teaches: 'x', fit: 'main' as const, suspicious: wrong[e.label] ?? e.bad, doubts: [] })) });
