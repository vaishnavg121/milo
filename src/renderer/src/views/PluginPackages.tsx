import { GraduationCap, Plug, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { CatalogEntry } from '../../../shared/pluginCatalog';
import type { PackageChoice, PackageView } from '../../../shared/plugins';
import type { FetchedSkill } from '../../../shared/skills';
import { first, KeepSkill } from '../components/Skills';
import { Button } from '../components/ui';
import { request } from '../state';

/** So many of a list at once: the rest comes with a search. */
const SHOWN = 30;

/** Packages for coding agents: Milo takes one apart, and the user picks its guides and connections. */
export function Packages({ installed, add }: { installed: Set<string | null>; add: (entry: CatalogEntry) => void }) {
  const [link, setLink] = useState('');
  const [query, setQuery] = useState('');
  const [list, setList] = useState<PackageChoice[] | null>(null);
  const [choices, setChoices] = useState<PackageChoice[]>([]);
  const [found, setFound] = useState<PackageView | null>(null);
  const [looking, setLooking] = useState(false);
  const [error, setError] = useState('');
  const [problem, setProblem] = useState('');
  const asked = useRef(0);
  useEffect(() => {
    void request('plugins.packages', {}).then(setList).catch((e: Error) => setProblem(e.message));
    return () => void (asked.current = -1);
  }, []);
  const look = async (at: string) => {
    const mine = ++asked.current;
    setLooking(true);
    setError('');
    setFound(null);
    setChoices([]);
    try {
      const got = await request('plugins.package', { link: at.trim() });
      // An answer about another one comes too late.
      if (mine !== asked.current) return;
      setFound(got.found);
      setChoices(got.choices);
    } catch (e) {
      if (mine === asked.current) setError((e as Error).message);
    } finally {
      if (mine === asked.current) setLooking(false);
    }
  };
  const needles = query.toLowerCase().split(/\s+/).filter(Boolean);
  const fits = (list || []).filter((p) => needles.every((n) => `${p.name} ${p.about} ${p.maker} ${p.kind}`.toLowerCase().includes(n)));
  const rows = (all: PackageChoice[], label: string) => (
    <ul className="skill-list" aria-label={label}>
      {all.map((p) => (
        <li key={`${p.link}/${p.name}`}>
          <Plug size={16} aria-hidden="true" />
          <div><strong>{p.name}</strong><span>{first(p.about)}</span><small>From {p.maker} on GitHub{p.kind && ` · ${p.kind}`}</small></div>
          <span className="skill-actions"><Button disabled={looking} aria-label={`Look into ${p.name}`} onClick={() => (setLink(p.link), void look(p.link))}>Look into it</Button></span>
        </li>
      ))}
    </ul>
  );
  return (
    <section className="plugin-packages" aria-label="Packages">
      <p className="muted">Packages for Claude Code and other agents hold guides, connections and programs. Milo takes one apart and installs nothing: you choose its guides and connections, and every agent can use them. Programs that start by themselves stay out.</p>
      <form className="skill-search" onSubmit={(e) => (e.preventDefault(), void look(link))}>
        <input type="text" aria-label="Address on GitHub" placeholder="github.com/name/project" maxLength={500} value={link} onChange={(e) => setLink(e.target.value)} />
        <Button type="submit" variant="primary" disabled={looking || link.trim().length < 3}><Search size={14} aria-hidden="true" /> Look into it</Button>
      </form>
      {error && <p role="alert" className="inline-error">{error}</p>}
      {looking && <p role="status">Reading what is in it…</p>}
      {choices.length > 0 && <><h3>This project holds {choices.length} packages</h3>{rows(choices, 'Packages of this project')}</>}
      {found && <Contents found={found} installed={installed} add={add} close={() => setFound(null)} />}
      {!found && !choices.length && !looking && (
        <>
          <h3>Anthropic’s official list</h3>
          {problem ? <p className="muted" role="status">Milo could not read the list: {problem}.</p> : !list ? <p className="muted" role="status">Reading the list…</p> : (
            <>
              <input type="search" className="skills-search" aria-label="Search the list" placeholder={`Search ${list.length} packages`} value={query} onChange={(e) => setQuery(e.target.value)} />
              {rows(fits.slice(0, SHOWN), 'Official packages')}
              {!fits.length && <p className="muted" role="status">Nothing in the list fits.</p>}
              {fits.length > SHOWN && <p className="muted">{fits.length - SHOWN} more. Search to see them.</p>}
            </>
          )}
        </>
      )}
    </section>
  );
}

function Contents({ found: p, installed, add, close }: { found: PackageView; installed: Set<string | null>; add: (entry: CatalogEntry) => void; close: () => void }) {
  const [mine, setMine] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState('');
  const [refused, setRefused] = useState<Record<string, string>>({});
  const [reading, setReading] = useState<FetchedSkill | null>(null);
  useEffect(() => void request('skills.view', {}).then((v) => setMine(new Set(v.skills.map((s) => s.id)))).catch(() => {}), []);
  const open = async (id: string) => {
    setBusy(id);
    await request('skills.open', { id }).then(setReading).catch((e: Error) => setRefused((all) => ({ ...all, [id]: e.message })));
    setBusy('');
  };
  return (
    <article className="package-contents" aria-label={p.name}>
      <header>
        <div>
          <h3>{p.name}{p.version && <small> {p.version}</small>}</h3>
          {p.about && <p>{p.about}</p>}
          <small><a href={p.link} target="_blank" rel="noreferrer">{p.source}</a></small>
        </div>
        <Button variant="ghost" onClick={close}>Back to the list</Button>
      </header>
      {p.note && <p role="note" className="package-note">{p.note}</p>}
      {p.guides.length > 0 && (
        <section aria-label="Guides">
          <h4>Guides ({p.guides.length})</h4>
          <p className="muted">Milo checks each one when you open it. Those that you keep are skills like all others.</p>
          <ul className="skill-list">
            {p.guides.map((s) => (
              <li key={s.id}>
                <GraduationCap size={16} aria-hidden="true" />
                <div><strong>{s.name}</strong><span>{first(s.about)}</span>{refused[s.id] && <small className="plugin-warn" role="alert">{refused[s.id]}</small>}</div>
                <span className="skill-actions">
                  {mine.has(s.id) ? <small>You have it</small> : <Button disabled={Boolean(busy) || Boolean(refused[s.id])} aria-label={`Read ${s.name} before you keep it`} onClick={() => void open(s.id)}>{busy === s.id ? 'Checking…' : 'Read'}</Button>}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {p.connections.length > 0 && (
        <section aria-label="Connections">
          <h4>Connections ({p.connections.length})</h4>
          <ul className="skill-list">
            {p.connections.map((c) => (
              <li key={c.id}>
                <Plug size={16} aria-hidden="true" />
                <div><strong>{c.name}</strong><span>{c.reviewed ? 'Milo has reviewed this plugin.' : 'Milo has not reviewed it. It is checked before you add it.'}</span><small><code>{c.launch}</code></small></div>
                <span className="skill-actions">{installed.has(c.id) ? <small>You have it</small> : <Button aria-label={`Add ${c.name}`} onClick={() => add(c.entry)}>Add</Button>}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {p.left.length > 0 && (
        <section aria-label="Left out">
          <h4>Left out ({p.left.length})</h4>
          <ul className="package-left">{p.left.map((l) => <li key={l.what}><strong>{l.what}</strong> <span>{l.why}</span></li>)}</ul>
        </section>
      )}
      {reading && <KeepSkill reading={reading} close={() => setReading(null)} kept={(v) => (setMine(new Set(v.skills.map((s) => s.id))), setReading(null))} />}
    </article>
  );
}
