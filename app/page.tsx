'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { ArrowDownToLine, ArrowRight, ArrowUp, Box, Braces, Check, CheckCheck, ChevronRight,
  Circle, CircleCheck, CircleDot, Clock3, Code2, FileCode2, Flame, Folder, FolderPlus,
  GitBranch, HardDrive, LoaderCircle, Play, Plus, Settings2, ShieldCheck, Square, Terminal,
  Workflow, X, XCircle } from 'lucide-react';

type Project = { id: string; name: string; created_at: string };
type Event = { id: number; at: string; level: string; message: string };
type FileRecord = { path: string; bytes: number; sha256: string; action: string };
type TestCase = { name: string; status: string; detail?: string };
type TestOutcome = { suite: string; passed: boolean; tests_run: number; duration_ms: number;
  exit_code: number; cases: TestCase[]; error?: string; command: string[] };
type Report = { completion_status: string; work_performed?: string[]; files?: FileRecord[];
  test_outcomes?: TestOutcome[]; errors?: string[]; warnings?: string[]; recommended_next_action: string };
type Task = { id: string; project_id: string; request: string; agent_id: string; status: string;
  created_at: string; updated_at: string; plan: { planner: string; supported: boolean; summary: string;
  steps: string[]; supported_request: string }; report: Report | null; events?: Event[];
  history?: { to_state: string; at: string }[] };
type Config = { planner: string; agents: { id: string; name: string }[];
  integrations: { name: string; enabled: boolean }[]; supported_request: string };
type Tab = 'activity' | 'files' | 'tests' | 'report';

const active = (task?: Task | null) => !!task && ['RUNNING', 'VERIFYING'].includes(task.status);
const label = (status: string) => status.charAt(0) + status.slice(1).toLowerCase();
const time = (value: string) => new Date(value).toLocaleTimeString([], { hour12: false });

async function api<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store',
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) {
    let message = `Request failed (${response.status}).`;
    try {
      const payload = await response.json();
      if (typeof payload.detail === 'string') message = payload.detail;
      else if (Array.isArray(payload.detail)) message = payload.detail.map((d: { msg: string }) => d.msg).join(' ');
    } catch { /* A proxy error may be plain text. */ }
    throw new Error(message);
  }
  return response.json() as Promise<T>;
}

function Status({ status }: { status: string }) {
  return <span className={`status status-${status.toLowerCase()}`}><i />{label(status)}</span>;
}

export default function Dashboard() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projectId, setProjectId] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [task, setTask] = useState<Task | null>(null);
  const [config, setConfig] = useState<Config | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [connectionError, setConnectionError] = useState('');
  const [request, setRequest] = useState('');
  const [creating, setCreating] = useState(false);
  const [projectName, setProjectName] = useState('');
  const [settings, setSettings] = useState(false);
  const [tab, setTab] = useState<Tab>('activity');
  const [file, setFile] = useState<{ path: string; content: string } | null>(null);
  const [fileLoading, setFileLoading] = useState(false);

  useEffect(() => {
    let stopped = false;
    async function connect() {
      try {
        const [p, t, c] = await Promise.all([api<Project[]>('/projects'), api<Task[]>('/tasks'), api<Config>('/settings')]);
        if (stopped) return;
        setProjects(p); setTasks(t); setConfig(c);
        setProjectId(p[0]?.id || '');
        setSelectedId(t.find(item => item.project_id === p[0]?.id)?.id || '');
        setConnectionError('');
      } catch {
        if (!stopped) setConnectionError('Cannot reach the local backend. Start services with scripts/dev.ps1, then reload.');
      } finally { if (!stopped) setLoading(false); }
    }
    void connect();
    return () => { stopped = true; };
  }, []);

  useEffect(() => {
    let stopped = false;
    let fetching = false;
    const interval = setInterval(async () => {
      if (fetching) return;
      fetching = true;
      try {
        const items = await api<Task[]>('/tasks');
        if (!stopped) setTasks(items);
      } catch { /* The selected-task poll and initial connection surface connection errors. */ }
      finally { fetching = false; }
    }, 1500);
    return () => { stopped = true; clearInterval(interval); };
  }, []);

  useEffect(() => {
    setTask(null); setFile(null);
    if (!selectedId) return;
    let stopped = false;
    let fetching = false;
    const refresh = async () => {
      if (fetching) return;
      fetching = true;
      try {
        const data = await api<Task>(`/tasks/${selectedId}`);
        if (!stopped) {
          setTask(data); setTasks(items => items.map(item => item.id === data.id ? data : item));
          setConnectionError('');
        }
      } catch (err) { if (!stopped) setConnectionError(`Live updates paused: ${(err as Error).message}`); }
      finally { fetching = false; }
    };
    void refresh();
    const interval = setInterval(refresh, 1000);
    return () => { stopped = true; clearInterval(interval); };
  }, [selectedId]);

  useEffect(() => {
    if (!settings) return;
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setSettings(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [settings]);

  const project = projects.find(p => p.id === projectId);
  const projectTasks = tasks.filter(t => t.project_id === projectId);
  const running = tasks.find(active);
  const files = task?.report?.files || [];
  const outcomes = task?.report?.test_outcomes || [];
  const totalTests = outcomes.reduce((sum, item) => sum + item.tests_run, 0);
  const passedTests = outcomes.reduce((sum, item) => sum + item.cases.filter(c => c.status === 'passed').length, 0);

  async function action(work: () => Promise<void>) {
    setBusy(true); setError('');
    try { await work(); } catch (err) { setError((err as Error).message || 'Something went wrong.'); }
    finally { setBusy(false); }
  }

  function selectProject(id: string) {
    setProjectId(id); setSelectedId(tasks.find(t => t.project_id === id)?.id || '');
    setRequest(''); setError(''); setTab('activity');
  }

  function selectTask(item: Task) {
    setProjectId(item.project_id); setSelectedId(item.id); setTab('activity'); setError('');
  }

  function createProject(event: FormEvent) {
    event.preventDefault();
    void action(async () => {
      const item = await api<Project>('/projects', { name: projectName });
      setProjects(items => [item, ...items]); setProjectId(item.id); setSelectedId('');
      setProjectName(''); setCreating(false);
    });
  }

  function submitTask(event: FormEvent) {
    event.preventDefault();
    void action(async () => {
      const item = await api<Task>(`/projects/${projectId}/tasks`, { request, agent_id: 'demo' });
      setTasks(items => [item, ...items]); setSelectedId(item.id); setTask(item);
      setRequest(''); setTab('activity');
    });
  }

  async function execute(command: 'start' | 'cancel') {
    await action(async () => {
      const item = await api<Task>(`/tasks/${selectedId}/${command}`, {});
      setTask(item); setTasks(items => items.map(t => t.id === item.id ? item : t));
      if (command === 'start') setTab('activity');
    });
  }

  async function inspectFile(name: string) {
    setFileLoading(true); setError('');
    try { setFile(await api(`/tasks/${selectedId}/files/${encodeURIComponent(name)}`)); }
    catch (err) { setError((err as Error).message); }
    finally { setFileLoading(false); }
  }

  function downloadReport() {
    if (!task?.report) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(task.report, null, 2)], { type: 'application/json' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = `jev-forge-${task.id}.json`;
    anchor.click(); URL.revokeObjectURL(url);
  }

  return <div className="studio">
    <aside className="sidebar">
      <a className="brand" href="/" aria-label="Jev Forge home"><span className="brand-icon"><Flame size={23} /></span><span>jev<span className="brand-light">forge</span><small>DEVELOPMENT STUDIO</small></span></a>
      <div className="workspace-tag"><span className="avatar">J</span><span>Personal workspace<small>Local environment</small></span><HardDrive size={14} /></div>
      <div className="section-label">PROJECTS <button className="icon-button" title="Create project" aria-label="Create project" onClick={() => setCreating(!creating)}><Plus size={15} /></button></div>
      {creating && <form className="project-form" onSubmit={createProject}><label htmlFor="project-name">Project name</label><input id="project-name" autoFocus value={projectName} onChange={e => setProjectName(e.target.value)} maxLength={80} placeholder="e.g. Calculator lab" required /><div><button className="small-button accent" disabled={busy || !projectName.trim()}>Create</button><button type="button" className="small-button" onClick={() => setCreating(false)}>Cancel</button></div></form>}
      <nav aria-label="Projects" className="projects">{projects.map(p => <button key={p.id} className={`project-link ${p.id === projectId ? 'selected' : ''}`} onClick={() => selectProject(p.id)}><Folder size={16} /><span>{p.name}</span>{p.id === projectId && <ChevronRight size={14} />}</button>)}</nav>
      {!projects.length && !loading && <p className="sidebar-empty">Your next project starts here.</p>}
      <button className="add-project" onClick={() => setCreating(true)}><FolderPlus size={15} />New project</button>
      <div className="section-label recent-heading">RECENT TASKS <span>{tasks.length}</span></div>
      <nav aria-label="Recent tasks" className="recent-tasks">{tasks.slice(0, 8).map(t => <button key={t.id} className={`recent-task ${selectedId === t.id ? 'current' : ''}`} onClick={() => selectTask(t)}><span className={`task-dot dot-${t.status.toLowerCase()}`} /><span>{t.request}<small>{label(t.status)}</small></span></button>)}</nav>
      {!tasks.length && <p className="sidebar-empty">Plans, runs, and their history<br />will live here.</p>}
      <div className="sidebar-bottom"><div className="local-note"><ShieldCheck size={17} /><div>Yours, locally.<small>No API keys. No cloud required.</small></div></div><button className="settings-button" onClick={() => setSettings(true)}><Settings2 size={16} />Settings & integrations<span>v0.1</span></button></div>
    </aside>

    <main className="main">
      <header className="topbar"><div><Workflow size={16} /><span>Workspace</span><ChevronRight size={13} /><strong>{project?.name || 'Getting started'}</strong></div><span className={`connection ${connectionError ? 'offline' : ''}`}><i />{connectionError ? 'Backend unavailable' : loading ? 'Connecting' : 'Local environment'}</span></header>
      <div className="workspace-header"><div><div className="eyebrow"><span /> BUILD WITH INTENT</div><h1>{project?.name || 'Your ideas. Ready to build.'}</h1><p>A clear plan. Real files. Verified results.</p></div><span className="milestone"><Box size={14} />M1 <span>/</span> PROTOTYPE</span></div>
      {(error || connectionError) && <div className="error-banner" role="alert"><XCircle size={17} /><span>{error || connectionError}</span>{error && <button className="icon-button" aria-label="Dismiss error" onClick={() => setError('')}><X size={16} /></button>}</div>}
      <div className="work-grid">
        <section className="builder">
          <div className="panel-heading"><div><Braces size={17} /><h2>Task workbench</h2></div><span className="subtle">{projectTasks.length} {projectTasks.length === 1 ? 'task' : 'tasks'}</span></div>
          {loading ? <div className="empty-state"><LoaderCircle className="spin" /><h3>Opening your workspace</h3></div> : !project ? <div className="welcome"><div className="welcome-icon"><Code2 size={34} /></div><span className="eyebrow">THE FIRST SPARK</span><h2>Make room for<br />your next idea.</h2><p>Create a project, give it a task, and follow every step from a reviewed plan to tested code.</p><button className="primary" onClick={() => setCreating(true)}><Plus size={16} />Create your first project</button><div className="welcome-features"><span><HardDrive size={15} />Local files</span><span><ShieldCheck size={15} />Independent tests</span></div></div> : <>
            {task ? <div className="task-content">
              <div className="task-meta"><span className="mono">TASK / {task.id.slice(0, 8).toUpperCase()}</span><Status status={task.status} /></div>
              <div className="request-message"><span className="avatar">J</span><div><div className="message-label">You <time>{time(task.created_at)}</time></div><p>{task.request}</p></div></div>
              <div className="plan-card"><div className="plan-title"><span className="plan-icon"><Workflow size={17} /></span><div><h3>Implementation plan</h3><span>Deterministic recipe planner · no AI model</span></div></div><p>{task.plan.summary}</p>
                {task.plan.steps.length > 0 && <ol className="plan-steps">{task.plan.steps.map((step, index) => <li key={step}><span>{task.status === 'SUCCEEDED' ? <Check size={12} /> : String(index + 1).padStart(2, '0')}</span>{step}</li>)}</ol>}
                {!task.plan.supported && <button className="text-button" onClick={() => { setSelectedId(''); setRequest(config?.supported_request || task.plan.supported_request); }}>Use supported calculator recipe <ArrowRight size={14} /></button>}
                {task.status === 'PLANNED' && task.plan.supported && <div className="plan-review"><span><ShieldCheck size={14} />Review the plan, then start when ready.</span><button className="primary" disabled={busy || !!running} onClick={() => void execute('start')}><Play size={14} />Start execution</button></div>}
              </div>
              {task.report && <div className={`completion completion-${task.status.toLowerCase()}`}><div>{task.status === 'SUCCEEDED' ? <CircleCheck size={21} /> : active(task) ? <LoaderCircle className="spin" size={21} /> : <CircleDot size={21} />}<h3>{task.status === 'SUCCEEDED' ? 'Built. Tested. Ready for review.' : active(task) ? 'Collecting execution evidence' : `Execution ${label(task.status).toLowerCase()}`}</h3></div><p>{task.report.recommended_next_action}</p>{!active(task) && <button className="text-button" onClick={() => setTab('report')}>View completion report <ArrowRight size={14} /></button>}</div>}
              <div className="task-controls">{(['PENDING', 'PLANNED', 'RUNNING', 'VERIFYING'].includes(task.status)) && <button className="cancel-button" disabled={busy} onClick={() => void execute('cancel')}><Square size={12} />{active(task) ? 'Stop execution' : 'Cancel task'}</button>}<button className="text-button" onClick={() => { setSelectedId(''); setRequest(''); }}><Plus size={14} />New task</button></div>
            </div> : selectedId ? <div className="empty-state"><LoaderCircle className="spin" /><p>Loading task…</p></div> : <div className="new-task-empty"><span className="welcome-icon"><Terminal size={28} /></span><h2>What are we building?</h2><p>Describe a task below. Review the plan before a single file is written.</p><div className="recipe-card"><span className="eyebrow">AVAILABLE IN M1</span><h3>Python calculator <span>DEMO</span></h3><p>Four operations, input validation, and an independent acceptance suite.</p><button className="text-button" onClick={() => setRequest(config?.supported_request || '')}>Use this task <ArrowRight size={14} /></button></div></div>}
            {!selectedId && <form className="composer" onSubmit={submitTask}><label htmlFor="task-request">YOUR DEVELOPMENT TASK</label><textarea id="task-request" value={request} onChange={e => setRequest(e.target.value)} placeholder="Describe what you want to build…" maxLength={8000} required rows={4} /><div className="composer-footer"><span><HardDrive size={13} />Demo local agent</span><button className="submit-task" title="Generate plan" aria-label="Generate plan" disabled={busy || !request.trim()}>{busy ? <LoaderCircle size={17} className="spin" /> : <ArrowUp size={18} />}</button></div><p className="composer-note">M1 runs the calculator recipe. Other requests are saved for future integrations.</p></form>}
          </>}
          <div className="agent-footer"><span className="agent-icon"><Terminal size={17} /></span><div><strong>Demo local agent</strong><small>Predefined recipe · Python · disposable workspace</small></div><span className="agent-badge">{running ? 'BUSY' : 'READY'}</span></div>
        </section>

        <section className="execution"><div className="panel-heading"><div><Terminal size={16} /><h2>Execution</h2></div><span className={`live-indicator ${active(task) ? 'is-live' : ''}`}><i />{active(task) ? 'LIVE' : 'EVIDENCE'}</span></div><div className="execution-tabs" role="tablist" aria-label="Execution evidence">{([['activity', 'Activity'], ['files', 'Files'], ['tests', 'Tests'], ['report', 'Report']] as const).map(([key, name]) => <button key={key} id={`tab-${key}`} role="tab" aria-selected={tab === key} aria-controls="evidence-panel" className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>{name}{key === 'files' && files.length > 0 && <span>{files.length}</span>}{key === 'tests' && totalTests > 0 && <span>{totalTests}</span>}</button>)}</div>
          <div className="evidence-body" id="evidence-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
            {tab === 'activity' && <><div className="execution-summary"><span className="terminal-icon"><Code2 size={21} /></span><div><strong>{task ? active(task) ? 'Execution in progress' : label(task.status) : 'Ready when you are'}</strong><p>{task ? `Task ${task.id.slice(0, 8)} · Demo agent` : 'Your execution timeline will appear here.'}</p></div></div><div className="log-heading"><span>EVENT LOG</span><span>{task?.events?.length || 0} events</span></div><div className="logs" aria-live="polite" aria-relevant="additions text">{task?.events?.map(event => <div className={`log log-${event.level}`} key={event.id}><time>{time(event.at)}</time><span>{event.message}</span></div>)}{!task?.events?.length && <div className="log-empty"><span>$</span> Awaiting your first run<span className="cursor" /></div>}</div>{active(task) && <button className="stop-wide" disabled={busy} onClick={() => void execute('cancel')}><Square size={12} />Stop execution</button>}<div className="execution-note"><ShieldCheck size={15} /><p>Success is earned by independent tests.<br />Every state change is saved locally.</p></div></>}
            {tab === 'files' && <>{files.length ? <><div className="file-summary">{files.length} files in the disposable task workspace</div><div className="file-list">{files.map(item => <button key={item.path} className={file?.path === item.path ? 'selected' : ''} onClick={() => void inspectFile(item.path)} disabled={fileLoading}><FileCode2 size={16} /><span>{item.path}<small>{item.bytes.toLocaleString()} bytes · SHA-256 {item.sha256.slice(0, 10)}</small></span><span className="file-action">A</span></button>)}</div>{fileLoading ? <p className="subtle">Loading file…</p> : file ? <div className="code-preview"><div>{file.path}</div><pre>{file.content}</pre></div> : <p className="hint">Select a file to inspect its actual contents.</p>}<p className="workspace-path mono">.jev-forge/workspaces/{task?.project_id}/{task?.id}/</p></> : <Empty icon={<FileCode2 />} title="No files yet" text="Generated files and their hashes appear after the agent writes them." />}</>}
            {tab === 'tests' && <>{outcomes.length ? <><div className={`test-total ${outcomes.every(o => o.passed) ? 'passing' : 'failing'}`}><ShieldCheck size={24} /><div><strong>{passedTests} / {totalTests} tests passed</strong><span>Actual Python subprocess results</span></div></div>{outcomes.map(outcome => <div className="test-suite" key={outcome.suite}><h3>{outcome.suite === 'acceptance' ? 'Independent acceptance' : 'Agent unit tests'}<span>{outcome.duration_ms} ms</span></h3><p className="mono subtle">Exit {outcome.exit_code} · {outcome.passed ? 'PASS' : 'FAIL'}</p>{outcome.error && <p className="test-error">{outcome.error}</p>}{outcome.cases.map(test => <details key={test.name} className={`test-case ${test.status}`}><summary>{test.status === 'passed' ? <Check size={13} /> : <X size={13} />}<span>{test.name.split('.').pop()?.replace(/^test_/, '').replaceAll('_', ' ')}</span></summary><pre>{test.detail || `Passed: ${test.name}`}</pre></details>)}</div>)}</> : <Empty icon={<ShieldCheck />} title="Verification awaits" text="Developer tests and a separate acceptance suite run after files are created." />}</>}
            {tab === 'report' && <>{task?.report ? <><div className="report-title"><h3>Structured report</h3><button className="icon-button" title="Download report JSON" aria-label="Download report JSON" onClick={downloadReport}><ArrowDownToLine size={16} /></button></div><Status status={task.report.completion_status} /><dl className="report-facts"><div><dt>Task ID</dt><dd className="mono">{task.id}</dd></div><div><dt>Adapter</dt><dd>demo · v1 schema</dd></div><div><dt>Files recorded</dt><dd>{files.length}</dd></div><div><dt>Tests executed</dt><dd>{totalTests}</dd></div></dl>{task.report.errors?.map(e => <p key={e} className="report-error">{e}</p>)}{task.report.warnings?.map(w => <p key={w} className="report-warning">{w}</p>)}<h4 className="section-label">RECOMMENDED NEXT ACTION</h4><p className="report-next">{task.report.recommended_next_action}</p><details className="raw-report"><summary>Inspect full JSON</summary><pre>{JSON.stringify(task.report, null, 2)}</pre></details></> : <Empty icon={<CheckCheck />} title="An evidence trail, not a guess" text="The structured report collects work performed, commands, test outcomes, and errors." />}</>}
          </div><div className="execution-footer"><GitBranch size={13} /><span>Local execution</span><span>SQLite persistence</span></div>
        </section>
      </div><footer className="page-footer"><span>JEV FORGE <span className="subtle">/</span> v0.1.0</span><span><Circle size={9} />One task at a time. Every step accounted for.</span></footer>
    </main>

    {settings && <div className="modal-backdrop" onClick={() => setSettings(false)}><section className="settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title" onClick={e => e.stopPropagation()}><div className="report-title"><h2 id="settings-title">Settings & integrations</h2><button autoFocus className="icon-button" aria-label="Close settings" onClick={() => setSettings(false)}><X size={19} /></button></div><p>M1 is fully local and requires no API keys.</p><div className="setting-row"><span>Planner</span><strong>{config?.planner || 'Unavailable'}</strong></div><div className="setting-row"><span>Active agent</span><strong>Demo local agent</strong></div><div className="setting-row"><span>Concurrency</span><strong>One execution</strong></div>{config?.integrations.map(item => <div className="setting-row" key={item.name}><span>{item.name}</span><span className="future-badge">Future integration · disabled</span></div>)}<p className="hint">Path restrictions are not a security sandbox. Run only the built-in demo recipe. Data is stored in .jev-forge unless JEV_DATA_DIR is configured.</p><button className="primary" onClick={() => setSettings(false)}>Done <Check size={14} /></button></section></div>}
  </div>;
}

function Empty({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return <div className="empty-state"><span className="empty-icon">{icon}</span><h3>{title}</h3><p>{text}</p></div>;
}
