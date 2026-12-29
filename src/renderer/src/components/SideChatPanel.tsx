import { useCallback, useEffect, useRef, useState } from 'react';
import { Eye, MoreHorizontal, Plus, RefreshCw, Send } from 'lucide-react';
import { ASK_PROMPTS, SIDE_RUNTIME_REASON, appendToDraft, type SideChatSummary, type SideContextMode, type SideContextPreview, type SideRuntime } from '../../../shared/sideChat';
import { runtimeLabel } from '../../../shared/runtimes';
import { request, useMilo } from '../state';
import { useAgent } from '../agentState';
import { AgentPanel } from './AgentPanel';
import { attachmentsChanged } from './AttachmentTray';
import { useAccounts } from './AccountPanel';
import { Button, Dialog, IconButton } from './ui';
import type { RuntimeControl } from './SessionToolbar';
import type { Message } from '../../../shared/contracts';
import { ChatScope } from '../chatScope';

const MODES: [SideContextMode, string, string][] = [
  ['follow', 'Follow Main Chat', 'Before each question, what is new in the main conversation is added.'],
  ['snapshot', 'Snapshot', 'The main conversation as it is now, frozen and sent once.'],
  ['custom', 'Custom', 'Only the main-conversation messages you pick, sent once.'],
  ['independent', 'Independent', 'No main-conversation context.'],
];
const UNAVAILABLE: RuntimeControl['unavailable'] = { opencode: SIDE_RUNTIME_REASON.opencode, antigravity: SIDE_RUNTIME_REASON.antigravity };
const SIDE_ORDER: SideRuntime[] = ['claude-code', 'codex', 'cursor'];
// Suggestions follow what the main conversation is about (v0.10.6): project work, a general
// conversation, or nothing yet. Choosing one only fills the draft.
const PROJECT_SUGGESTIONS = ['What is the main agent doing right now?', 'Review the plan so far for risks', 'Explain the latest change in plain words', 'What should I check before approving?'];
const GENERAL_SUGGESTIONS = ['Explain the last answer more simply', 'Give me an example of the main idea', 'Check the last answer for mistakes', 'What should I learn first to follow this?'];
const FRESH_SUGGESTIONS = ['Explain a concept step by step', 'Help me plan a study session', 'Summarise a document I attach', 'Compare two options with pros and cons'];

/** Excerpts sent from Main Chat before the panel was open: picked up when it opens. */
const queuedAsks: { parentId: string; excerpt: string; source: string }[] = [];
/** "Ask Side Chat": attach an excerpt (with its source) to the Side Chat draft. Nothing is sent. */
export function askSideChat(detail: { parentId: string; excerpt: string; source: string }) {
  queuedAsks.push(detail);
  window.dispatchEvent(new CustomEvent('milo:ask-side', { detail }));
}
/** The agent a new side conversation starts with: the last one you used, else the one of the main conversation, else the first signed in. */
function lastSideRuntime(): SideRuntime | null {
  try {
    const v = localStorage.getItem('milo.side.runtime') as SideRuntime | null;
    return v && SIDE_ORDER.includes(v) ? v : null;
  } catch {
    return null;
  }
}
function rememberSideRuntime(r: string) {
  try {
    if (SIDE_ORDER.includes(r as SideRuntime)) localStorage.setItem('milo.side.runtime', r);
  } catch {}
}

/**
 * Side Chat: a separate conversation about the main one, with its own agent and model. Advisory:
 * it runs in the runtime's read-only Chat mode (it can read the project, not change it); the main agent keeps working.
 */
export function SideChatPanel({ parentId, mainLabel, openSettings, openFull, onActive }: { parentId: string; mainLabel: string; openSettings?: RuntimeControl['setup']; openFull: (id: string) => void; /** The side conversation in view. */ onActive?: (id: string) => void }) {
  const { data, refresh, notify, attempt } = useMilo();
  const { workspace } = useAgent();
  const accounts = useAccounts();
  const [list, setList] = useState<SideChatSummary[] | null>(null);
  const autoCreated = useRef(false);
  const [preview, setPreview] = useState<SideContextPreview | null>(null);
  const [inspecting, setInspecting] = useState(false);
  const [menu, setMenu] = useState(false);
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState('');
  const [picking, setPicking] = useState<string[] | null>(null);
  const [parentMessages, setParentMessages] = useState<{ id: string; role: string; content: string }[]>([]);
  const [error, setError] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  // Where the excerpt just attached with "Ask Side Chat" came from, for the quick prompts.
  const [ask, setAsk] = useState<string | null>(null);
  const [parentProject, setParentProject] = useState<'none' | 'folder' | null>(null);
  const draftReady = useRef(false);
  const activeRef = useRef<string | null>(null);
  useEffect(() => {
    let live = true;
    void request('project.forChat', { chatId: parentId })
      .then((p) => live && setParentProject(p.kind))
      .catch(() => {});
    return () => void (live = false);
  }, [parentId]);
  const takeAsks = async (chatId: string) => {
    for (let i; (i = queuedAsks.findIndex((q) => q.parentId === parentId)) >= 0; ) {
      const [{ excerpt, source }] = queuedAsks.splice(i, 1);
      try {
        await request('attachment.excerpt', { chatId, from: 'main', source, text: excerpt });
        attachmentsChanged();
        setAsk(source);
      } catch (e) {
        setError((e as Error).message);
      }
    }
  };
  useEffect(() => {
    const handler = (e: Event) => {
      if ((e as CustomEvent<{ parentId: string }>).detail?.parentId === parentId && activeRef.current && draftReady.current) void takeAsks(activeRef.current);
    };
    window.addEventListener('milo:ask-side', handler);
    return () => window.removeEventListener('milo:ask-side', handler);
  }, [parentId]);
  const history = useRef<HTMLDivElement>(null);
  const activeId = data.preferences.sideChatActive?.[parentId];
  const active = list?.find((s) => s.id === activeId) || list?.[0] || null;
  activeRef.current = active?.id || null;
  useEffect(() => onActive?.(active?.id || ''), [active?.id]);
  const ws = workspace?.id;
  const fullTitle = (data.chats.find((c) => c.id === parentId)?.title || 'this conversation').replace(/^Untitled chat$/, 'this conversation');
  const mainTitle = fullTitle.length > 56 ? `${fullTitle.slice(0, 56).replace(/\s+\S*$/, '')}…` : fullTitle;

  const load = useCallback(async () => {
    try {
      setList(await request('sidechat.list', { parentId }));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [parentId]);
  useEffect(() => void load(), [load]);
  // The side conversation's agent was changed from its composer: its name and label follow.
  useEffect(() => {
    const changed = (e: Event) => {
      const id = (e as CustomEvent<{ chatId: string }>).detail?.chatId;
      if (list?.some((s) => s.id === id)) void load();
    };
    window.addEventListener('milo:runtime-selected', changed);
    return () => window.removeEventListener('milo:runtime-selected', changed);
  }, [list, load]);
  // Opening Side Chat gives you a ready conversation at once (the composer, model picker and
  // context are there; nothing is sent). One empty side conversation is created at most.
  useEffect(() => {
    if (!list || list.length || autoCreated.current) return;
    const ready = (r: SideRuntime) => {
      const a = accounts.get(r);
      return a?.state === 'signed-in' && !a.runtimeBlocked;
    };
    const decide = () => lastSideRuntime() || SIDE_ORDER.find((r) => runtimeLabel[r] === mainLabel && ready(r)) || SIDE_ORDER.find(ready) || SIDE_ORDER.find((r) => accounts.get(r)?.installed) || 'claude-code';
    if (!accounts.snapshot && !lastSideRuntime()) {
      // Give the account check a moment so the first agent is one you can use.
      const t = setTimeout(() => {
        if (!autoCreated.current) {
          autoCreated.current = true;
          create(decide());
        }
      }, 1500);
      return () => clearTimeout(t);
    }
    autoCreated.current = true;
    create(decide());
  }, [list, accounts.snapshot]);
  useEffect(() => {
    if (active?.runtime) rememberSideRuntime(active.runtime);
  }, [active?.runtime]);
  // Draft per side conversation, kept like the main draft.
  useEffect(() => {
    if (!active) return;
    let live = true;
    draftReady.current = false;
    void request('chat.get', { id: active.id }).then((d) => {
      if (!live) return;
      setDraft(d.draft || '');
      draftReady.current = true;
      // Excerpts sent while the panel was opening.
      void takeAsks(active.id);
    });
    setPreview(null);
    return () => void (live = false);
  }, [active?.id]);
  useEffect(() => {
    if (active) void request('chat.draft', { id: active.id, text: draft }).catch(() => {});
  }, [draft, active?.id]);
  // The side conversation's saved messages (it is not in the main snapshot): refreshed while open,
  // re-rendered only when something changed.
  useEffect(() => {
    if (!active) return setMessages([]);
    let live = true;
    let last = '';
    const read = () =>
      void request('chat.get', { id: active.id })
        .then((d) => {
          const key = `${d.messages.length}:${d.messages.at(-1)?.id || ''}:${d.messages.at(-1)?.content.length || 0}`;
          if (live && key !== last) {
            last = key;
            setMessages(d.messages);
          }
        })
        .catch(() => {});
    read();
    const t = setInterval(() => document.visibilityState === 'visible' && read(), 1500);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [active?.id]);

  const select = (id: string) =>
    void attempt(async () => {
      await request('preferences.update', { sideChatActive: { ...(data.preferences.sideChatActive || {}), [parentId]: id } });
      await refresh();
    });
  const create = (runtime: SideRuntime) =>
    void attempt(async () => {
      setCreating(false);
      rememberSideRuntime(runtime);
      const s = await request('sidechat.create', { parentId, runtime });
      await load();
      await request('preferences.update', { sideChatActive: { ...(data.preferences.sideChatActive || {}), [parentId]: s.id } });
      await refresh();
    });
  const inspect = async () => {
    if (!active) return;
    try {
      setPreview(await request('sidechat.inspect', { id: active.id, ...(ws ? { workspaceId: ws } : {}) }));
      setInspecting(true);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const setMode = (mode: SideContextMode) =>
    void attempt(async () => {
      if (!active) return;
      if (mode === 'custom') {
        const d = await request('chat.get', { id: parentId });
        setParentMessages(d.messages.filter((m) => m.role === 'user' || m.role === 'assistant').map((m) => ({ id: m.id, role: m.role, content: m.content })));
        setPicking(d.messages.filter((m) => m.role === 'user').map((m) => m.id));
        return;
      }
      await request('sidechat.configure', { id: active.id, mode, ...(ws ? { workspaceId: ws } : {}) });
      await load();
      if (inspecting) await inspect();
    });
  const applyCustom = () =>
    void attempt(async () => {
      if (!active || !picking) return;
      await request('sidechat.configure', { id: active.id, mode: 'custom', custom: { messageIds: picking, layers: ['objective', 'history', 'project', 'evidence'] }, ...(ws ? { workspaceId: ws } : {}) });
      setPicking(null);
      await load();
      await inspect();
    });
  /** Queue the main conversation's context just before the side question is sent. */
  const beforeSend = useCallback(async () => {
    if (!active) return;
    const p = await request('sidechat.prepare', { id: active.id, ...(ws ? { workspaceId: ws } : {}) });
    setPreview(p);
    // The conversation needs the room once a question is on its way.
    setInspecting(false);
  }, [active?.id, ws]);

  /** Attach selected side text (or the last reply) to the main draft. Nothing is sent. */
  const sendToMain = async () => {
    if (!active) return;
    const selection = window.getSelection();
    let text = selection && history.current && selection.rangeCount && history.current.contains(selection.anchorNode) ? selection.toString() : '';
    const replies = (await request('chat.get', { id: active.id })).messages.filter((m) => m.role === 'assistant').reverse();
    if (!text.trim()) text = replies[0]?.content || '';
    if (!text.trim()) return notify('Nothing to send yet: select text in Side Chat or wait for a reply.', true);
    // The agent that wrote it, which may not be the one chosen now.
    const author = (replies.find((m) => m.content.includes(text.trim())) || replies[0])?.agentId;
    const runtime = author && author in runtimeLabel ? author : (await request('runtime.get', { chatId: active.id }).catch(() => active.runtime));
    await request('attachment.excerpt', { chatId: parentId, from: 'side', source: runtimeLabel[runtime as 'codex'] || runtime, text });
    attachmentsChanged();
    notify('Attached to your Main Chat message. Nothing was sent.');
  };

  const remove = () =>
    void attempt(async () => {
      setMenu(false);
      if (!active) return;
      if (await request('chat.remove', { id: active.id })) await load();
    });
  const promote = () =>
    void attempt(async () => {
      setMenu(false);
      if (!active) return;
      await request('sidechat.promote', { id: active.id });
      await refresh();
      openFull(active.id);
    });
  const rename = () => {
    setMenu(false);
    if (active) setRenaming({ id: active.id, title: active.title });
  };
  const saveName = () =>
    void attempt(async () => {
      const title = renaming?.title.trim();
      if (!renaming || !title) return;
      await request('chat.update', { id: renaming.id, title });
      setRenaming(null);
      await load();
    });

  if (!list) return <div className="side-chat" aria-label="Side Chat"><p className="muted side-chat-empty">Loading…</p></div>;
  return (
    <div className="side-chat" aria-label="Side Chat">
      <div className="side-top">
      <div className="side-chat-bar">
        {list.length > 0 && active ? (
          <select aria-label="Side conversations" value={active.id} onChange={(e) => select(e.target.value)}>
            {list.map((s) => (
              <option key={s.id} value={s.id}>{s.title}</option>
            ))}
          </select>
        ) : (
          <strong className="side-chat-title">Side Chat</strong>
        )}
        <div className="menu-container">
          <IconButton label="New side chat" aria-expanded={creating} onClick={() => setCreating(!creating)}>
            <Plus size={16} />
          </IconButton>
          {creating && (
            <>
              <div className="menu-dismiss" onClick={() => setCreating(false)} />
              <div className="dropdown-menu" role="menu" aria-label="Agent for the new side chat">
                {(['claude-code', 'codex', 'cursor'] as SideRuntime[]).map((r) => (
                  <button key={r} role="menuitem" onClick={() => create(r)}>{runtimeLabel[r]}</button>
                ))}
                <p className="menu-note">OpenCode and Antigravity cannot run a side session here.</p>
              </div>
            </>
          )}
        </div>
        {active && (
          <div className="menu-container">
            <IconButton label="Side chat actions" aria-expanded={menu} onClick={() => setMenu(!menu)}>
              <MoreHorizontal size={16} />
            </IconButton>
            {menu && (
              <>
                <div className="menu-dismiss" onClick={() => setMenu(false)} />
                <div className="dropdown-menu" role="menu">
                  <button role="menuitem" onClick={rename}>Rename</button>
                  <button role="menuitem" onClick={() => (setMenu(false), openFull(active.id))}>Open in full conversation</button>
                  <button role="menuitem" onClick={promote}>Promote to main conversation</button>
                  <button role="menuitem" onClick={remove}>Delete…</button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
        {active && (
          <div className="side-context" role="group" aria-label="Main Chat context">
            <select aria-label="Context mode" value={active.mode} onChange={(e) => setMode(e.target.value as SideContextMode)} title={MODES.find((m) => m[0] === active.mode)?.[2]}>
              {MODES.map(([id, label]) => (
                <option key={id} value={id}>{label}</option>
              ))}
            </select>
            <span className="side-context-state" role="status">
              {active.mode === 'independent' ? 'Not linked' : active.syncedAt ? `Linked · synced ${new Date(active.syncedAt).toLocaleTimeString()}` : `Linked to ${mainLabel}’s conversation`}
            </span>
            {inspecting && <IconButton label="Refresh" title="Read the context again" onClick={() => void inspect()}><RefreshCw size={15} /></IconButton>}
            <IconButton label={inspecting ? 'Hide context' : 'Inspect context'} title={inspecting ? 'Hide what the side agent gets' : 'See what the side agent gets'} onClick={() => (inspecting ? setInspecting(false) : void inspect())} aria-expanded={inspecting}>
              <Eye size={16} />
            </IconButton>
          </div>
        )}
      </div>
      {error && <p role="alert" className="inline-error">{error}</p>}
      {renaming && (
        <Dialog title="Rename side chat" close={() => setRenaming(null)}>
          <form
            className="dialog-form"
            onSubmit={(e) => {
              e.preventDefault();
              saveName();
            }}
          >
            <label>
              Side chat name
              <input autoFocus value={renaming.title} maxLength={100} required onChange={(e) => setRenaming({ ...renaming, title: e.target.value })} />
            </label>
            <div className="dialog-actions">
              <Button type="button" onClick={() => setRenaming(null)}>
                Cancel
              </Button>
              <Button variant="primary" disabled={!renaming.title.trim()}>Save name</Button>
            </div>
          </form>
        </Dialog>
      )}
      {!active ? (
        <div className="side-chat-empty">
          {list.length === 0 && autoCreated.current && !error ? (
            <p className="muted">Preparing Side Chat…</p>
          ) : (
            <>
              <p>Ask a separate agent about this conversation: explanations, research, checks or a second opinion.</p>
              <p className="muted">It gets the main conversation (and its attached documents) through Milo’s context engine and changes nothing{parentProject === 'folder' ? ': it can read the project, not edit it' : ''}.</p>
              <div className="settings-actions">
                {SIDE_ORDER.map((r) => (
                  <Button key={r} onClick={() => create(r)}>Ask {runtimeLabel[r]}</Button>
                ))}
              </div>
            </>
          )}
        </div>
      ) : (
        <>
          {picking && (
            <div className="side-pick" role="group" aria-label="Pick main-conversation messages">
              <p className="muted">Pick the messages the side agent gets (sent once with your next question).</p>
              <ul>
                {parentMessages.map((m) => (
                  <li key={m.id}>
                    <label className="check-row">
                      <input type="checkbox" checked={picking.includes(m.id)} onChange={(e) => setPicking(e.target.checked ? [...picking, m.id] : picking.filter((x) => x !== m.id))} />
                      <span><strong>{m.role === 'user' ? 'You' : mainLabel}</strong> · {m.content.slice(0, 120)}</span>
                    </label>
                  </li>
                ))}
              </ul>
              <div className="settings-actions">
                <Button variant="primary" disabled={!picking.length} onClick={applyCustom}>Use {picking.length} message{picking.length === 1 ? '' : 's'}</Button>
                <Button variant="ghost" onClick={() => setPicking(null)}>Cancel</Button>
              </div>
            </div>
          )}
          {inspecting && preview && (
            <div className="side-preview" aria-label="Prepared context">
              <p>
                {preview.summary} {preview.text ? `About ${preview.tokens.toLocaleString('en-US')} tokens${preview.budgetTokens ? ` of a ${preview.budgetTokens.toLocaleString('en-US')}-token budget` : ''}.` : ''}
              </p>
              {preview.mainBusy && <p className="muted">{mainLabel} is still working; its current turn is added when it finishes.</p>}
              {preview.warnings.map((w) => (
                <p key={w} className="muted">{w}</p>
              ))}
              {preview.text && <pre className="side-preview-text">{preview.text}</pre>}
            </div>
          )}
          {ask && (
            <div className="side-ask" role="group" aria-label="Ask about the excerpt">
              <span className="muted">The text from {ask} is attached. Ask:</span>
              {ASK_PROMPTS.map(([label, prompt]) => (
                <button
                  key={label}
                  type="button"
                  className="side-ask-chip"
                  onClick={() => {
                    setDraft((current) => appendToDraft(current, prompt));
                    setAsk(null);
                  }}
                >
                  {label}
                </button>
              ))}
              <button type="button" className="hub-link" onClick={() => setAsk(null)}>
                Write my own
              </button>
            </div>
          )}
          <div className="side-chat-history" ref={history}>
            <ChatScope.Provider value={active.id}>
            <AgentPanel
              key={active.id}
              chatId={active.id}
              interfaceMode="chat"
              draft={draft}
              onDraft={setDraft}
              openSettings={openSettings}
              beforeSend={beforeSend}
              unavailable={UNAVAILABLE}
              welcome={{
                lead:
                  active.mode === 'independent'
                    ? 'An independent conversation: it does not read the main one. Ask anything.'
                    : mainTitle !== 'this conversation'
                      ?`Ask about “${mainTitle}” without interrupting it. The latest main conversation is included with each question.`
                      : 'Ask anything without interrupting Main Chat.',
                suggestions: active.mode === 'independent' ? FRESH_SUGGESTIONS : parentProject === 'folder' ? PROJECT_SUGGESTIONS : mainTitle === 'this conversation' ? FRESH_SUGGESTIONS : GENERAL_SUGGESTIONS,
                note: parentProject === 'folder' ? 'Read-only: it can read the project but not change it.' : 'It answers, explains and researches; it changes nothing.',
              }}
              openChat={openFull}
              archivedMessages={messages}
            />
            </ChatScope.Provider>
          </div>
          <div className="side-chat-foot">
            <span className="muted">{parentProject === 'folder' ? 'Read-only' : 'Changes nothing'} · {runtimeLabel[active.runtime as 'codex'] || active.runtime} · separate from Main Chat ({mainLabel})</span>
            <Button onClick={() => void attempt(sendToMain)} title="Attaches the selected text (or the last reply) to your Main Chat message. Nothing is sent.">
              <Send size={14} /> Send to Main Chat
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
