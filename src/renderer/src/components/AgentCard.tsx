import { useEffect, useRef, useState, type ReactNode } from 'react';
import { FileText } from 'lucide-react';
import type { CodingRuntime } from '../../../shared/antigravity';
import { plainly } from '../../../shared/doing';
import { Milo } from '../mascot/Milo';
import { AgentLogo } from './AgentLogo';

/** How long something has been going on. */
export function since(iso: string, until?: string | null) {
  const s = Math.max(0, Math.round(((until ? Date.parse(until) : Date.now()) - Date.parse(iso)) / 1000));
  return s < 60 ? `${s} s` : s < 3600 ? `${Math.floor(s / 60)} min ${s % 60 ? `${s % 60} s` : ''}`.trim() : `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`;
}

export type AgentCardProps = {
  runtime: CodingRuntime | 'milo';
  /** What it is here: Primary agent, Builder, Tester. */
  role: string;
  who: string;
  /** What it works on. */
  task?: string;
  busy: boolean;
  startedAt?: string;
  doing: string;
  before?: string[];
  files?: string[];
  contextPercent?: number | null;
  /** Small facts, such as its cost or its own copy. */
  tags?: string[];
  output?: string;
  /** Sends the agent a word while it works. */
  guide?: (text: string) => Promise<boolean>;
  /** A small pill that opens over the page when you point at it or focus it, so nothing around it moves. */
  pill?: boolean;
  /** The name of that button. */
  guideLabel?: string;
  children?: ReactNode;
};

/** One agent at work: what it does right now, what it did before, and what one can do about it. Auto Mode and chats share it. */
export function AgentCard({ runtime, role, who, task, busy, startedAt, doing, before = [], files = [], contextPercent, tags = [], output, guide, guideLabel = 'Guide', pill = false, children }: AgentCardProps) {
  const now = busy ? plainly(doing) : { words: doing, exact: undefined };
  // One after another of the same kind is said once.
  const earlier = before.map((b) => ({ ...plainly(b), raw: b })).filter((b, i, all) => b.words !== (i ? all[i - 1].words : now.words)).slice(0, 2);
  const [writing, setWriting] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (writing) field.current?.focus();
  }, [writing]);
  async function send() {
    if (!guide || !text.trim() || sending) return;
    setSending(true);
    const sent = await guide(text.trim());
    setSending(false);
    if (!sent) return;
    setText('');
    setWriting(false);
  }
  const card = (
    <article
      className={`agent-card is-${runtime}${busy ? ' is-busy' : ''}${writing ? ' is-open' : ''}`}
      aria-label={`${role}: ${who}`}
      tabIndex={pill ? 0 : undefined}
      onKeyDown={(e) => {
        if (pill && e.key === 'Escape' && !e.defaultPrevented) (document.activeElement as HTMLElement | null)?.blur();
      }}
    >
      <header>
        {runtime === 'milo' ? <span className="agent-logo"><Milo face size={2} /></span> : <AgentLogo runtime={runtime} model={who} size={34} busy={busy} />}
        <div>
          <strong title={who}>{pill ? who.replace(/ \((?:low|medium|high|x?high|max|minimal)\)$/, '') : who}</strong>
          <small>{pill && <span className="agent-brief">{task || now.words}</span>}<span className="agent-role">{role}{busy && startedAt ? ` · ${since(startedAt)}` : ''}</span></small>
          {pill && task && <small className="agent-doing" key={now.words}>{now.words}{busy && startedAt ? ` · ${since(startedAt)}` : ''}</small>}
        </div>
      </header>
      <div className="agent-more">
      {task && <p className="agent-task" title={task}>{task}</p>}
      <div className="agent-now">
        {/* The key makes each new action slide in. */}
        <p key={now.words}>{now.words}</p>
        {now.exact && (
          <details className="agent-exact">
            <summary>Exact command</summary>
            <code>{now.exact}</code>
          </details>
        )}
        {output ? <pre>{output}</pre> : earlier.length > 0 && <ol>{earlier.map((b, i) => <li key={`${b.raw}${i}`} title={b.raw}>{b.words}</li>)}</ol>}
      </div>
      {(files.length > 0 || tags.length > 0 || contextPercent) && (
        <ul className="agent-facts">
          {files.length > 0 && <li key={`files-${files.length}`} title={files.join('\n')}><FileText size={12} aria-hidden="true" />{files.length === 1 ? files[0].split('/').at(-1) : `${files.length} files changed`}</li>}
          {tags.map((t) => <li key={t}>{t}</li>)}
          {contextPercent ? <li>{Math.round(contextPercent)}% of its memory used</li> : null}
        </ul>
      )}
      {writing ? (
        <form
          className="agent-guide"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <input ref={field} aria-label={`Tell ${who}`} value={text} onChange={(e) => setText(e.target.value)} placeholder={busy ? 'It stops, reads this and goes on…' : 'Its next task…'} onKeyDown={(e) => {
            if (e.key !== 'Escape') return;
            e.preventDefault();
            setWriting(false);
          }} />
          <button className="button button-primary" disabled={sending || !text.trim()}>{busy ? 'Tell it' : 'Send'}</button>
        </form>
      ) : (
        (children || guide) && (
          <footer>
            {guide && <button type="button" className="button button-secondary" onClick={() => setWriting(true)}>{guideLabel}</button>}
            {children}
          </footer>
        )
      )}
      </div>
    </article>
  );
  return pill ? <div className="agent-slot">{card}</div> : card;
}
