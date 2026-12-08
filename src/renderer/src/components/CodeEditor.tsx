import { useMilo } from '../state';
import { useEffect, useRef } from 'react';
import * as monaco from 'monaco-editor';
import EditorWorker from 'monaco-editor/editor/editor.worker.js?worker';
import JsonWorker from 'monaco-editor/language/json/json.worker.js?worker';
import CssWorker from 'monaco-editor/language/css/css.worker.js?worker';
import HtmlWorker from 'monaco-editor/language/html/html.worker.js?worker';
import TsWorker from 'monaco-editor/language/typescript/ts.worker.js?worker';
import type { BufferFile } from '../workspaceState';

self.MonacoEnvironment = {
  getWorker(_id, label) {
    if (label === 'json') return new JsonWorker();
    if (['css', 'scss', 'less'].includes(label)) return new CssWorker();
    if (['html', 'handlebars', 'razor'].includes(label)) return new HtmlWorker();
    if (['typescript', 'javascript'].includes(label)) return new TsWorker();
    return new EditorWorker();
  },
};
const languages: Record<string, string> = {
  ts: 'typescript',
  tsx: 'typescript',
  js: 'javascript',
  jsx: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  py: 'python',
  c: 'c',
  h: 'cpp',
  cc: 'cpp',
  cpp: 'cpp',
  hpp: 'cpp',
  java: 'java',
  json: 'json',
  html: 'html',
  htm: 'html',
  css: 'css',
  scss: 'scss',
  md: 'markdown',
  yml: 'yaml',
  yaml: 'yaml',
  sh: 'shell',
  bash: 'shell',
  ps1: 'powershell',
  txt: 'plaintext',
};
const language = (p: string) => languages[p.split('.').pop()?.toLowerCase() || ''] || 'plaintext';
export const token = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();
let visibleThemeUsers = 0;
let themeObserver: MutationObserver | undefined;
let appliedTheme = '';

function updateEditorTheme() {
  const style = getComputedStyle(document.documentElement);
  const color = (name: string) => style.getPropertyValue(name).trim();
  const theme: monaco.editor.IStandaloneThemeData = {
    base: document.documentElement.dataset.theme === 'light' ? 'vs' : 'vs-dark',
    inherit: true,
    rules: [
      { token: 'keyword', foreground: color('--syntax-keyword').slice(1) },
      { token: 'string', foreground: color('--syntax-string').slice(1) },
      { token: 'number', foreground: color('--syntax-number').slice(1) },
      { token: 'comment', foreground: color('--muted').slice(1) },
    ],
    colors: {
      'editor.background': color('--code-bg'),
      'editor.foreground': color('--text'),
      'editorLineNumber.foreground': color('--faint'),
      'editorCursor.foreground': color('--accent-text'),
      'editor.lineHighlightBackground': color('--surface'),
      'editor.selectionBackground': color('--raised'),
      'editorWidget.background': color('--surface'),
      'editorWidget.border': color('--raised'),
      'editorSuggestWidget.background': color('--surface'),
      'editorSuggestWidget.foreground': color('--text'),
      'input.background': color('--bg'),
      'input.foreground': color('--text'),
      focusBorder: color('--accent-text'),
    },
  };
  const signature = JSON.stringify(theme);
  if (signature === appliedTheme) return;
  monaco.editor.defineTheme('milo', theme);
  monaco.editor.setTheme('milo');
  appliedTheme = signature;
}

function observeEditorTheme() {
  // Monaco has one global theme. Keep the editor models mounted while hidden, but
  // avoid forcing a document-wide style calculation on their behalf in Settings.
  if (visibleThemeUsers++ === 0) {
    updateEditorTheme();
    themeObserver = new MutationObserver(updateEditorTheme);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'style'],
    });
  }
  return () => {
    if (--visibleThemeUsers === 0) themeObserver?.disconnect();
  };
}
export default function CodeEditor({
  files,
  active,
  edit,
  save,
  visible,
}: {
  files: BufferFile[];
  active: string | null;
  edit: (path: string, value: string) => void;
  save: () => void;
  visible: boolean;
}) {
  const { data } = useMilo();
  const tools = data.preferences.workspaceTools;
  const host = useRef<HTMLDivElement>(null),
    editor = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const models = useRef(
    new Map<
      string,
      {
        model: monaco.editor.ITextModel;
        listener: monaco.IDisposable;
        view: monaco.editor.ICodeEditorViewState | null;
        reset: number;
      }
    >(),
  );
  const previous = useRef<string | null>(null),
    callbacks = useRef({ edit, save });
  const namespace = useRef(crypto.randomUUID());
  callbacks.current = { edit, save };
  useEffect(() => (visible ? observeEditorTheme() : undefined), [visible]);
  useEffect(() => {
    const instance = monaco.editor.create(host.current!, {
      model: null,
      theme: 'milo',
      automaticLayout: true,
      fontFamily: token('--font-editor') || token('--font-mono'),
      fontLigatures: token('--code-ligatures') !== 'none',
      fontSize: 14,
      minimap: { enabled: false },
      scrollBeyondLastLine: false,
      renderLineHighlight: 'all',
      lineNumbers: 'on',
      padding: { top: 12 },
      ariaLabel: 'Source code editor',
      links: false,
      stickyScroll: { enabled: false },
      smoothScrolling: false,
    });
    editor.current = instance;
    instance.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () =>
      callbacks.current.save(),
    );
    return () => {
      instance.dispose();
      editor.current = null;
      for (const m of models.current.values()) {
        m.listener.dispose();
        m.model.dispose();
      }
      models.current.clear();
      previous.current = null;
    };
  }, []);
  useEffect(() => {
    const size = tools?.editorFontSize || 14;
    editor.current?.updateOptions({
      fontSize: size,
      lineHeight: Math.round(size * (Number(token('--font-code-line')) || 1.5)),
      wordWrap: tools?.wordWrap ? 'on' : 'off',
    });
  }, [tools?.editorFontSize, tools?.wordWrap]);
  // The editor font and ligatures (Appearance → Typography) apply live to the editor.
  useEffect(() => {
    const apply = () => {
      const size = tools?.editorFontSize || 14;
      editor.current?.updateOptions({ fontFamily: token('--font-editor') || token('--font-mono'), fontLigatures: token('--code-ligatures') !== 'none', lineHeight: Math.round(size * (Number(token('--font-code-line')) || 1.5)) });
      monaco.editor.remeasureFonts();
    };
    window.addEventListener('milo:typography', apply);
    return () => window.removeEventListener('milo:typography', apply);
  }, [tools?.editorFontSize]);
  useEffect(() => {
    const instance = editor.current;
    if (!instance) return;
    for (const [path, entry] of models.current)
      if (!files.some((f) => f.path === path)) {
        if (instance.getModel() === entry.model) instance.setModel(null);
        entry.listener.dispose();
        entry.model.dispose();
        models.current.delete(path);
      }
    for (const file of files) {
      let entry = models.current.get(file.path);
      if (!entry) {
        const model = monaco.editor.createModel(
          file.value,
          language(file.path),
          monaco.Uri.from({
            scheme: 'milo-source',
            path: '/' + namespace.current + '/' + file.path,
          }),
        );
        model.setEOL(
          file.eol === 'CRLF'
            ? monaco.editor.EndOfLineSequence.CRLF
            : monaco.editor.EndOfLineSequence.LF,
        );
        entry = {
          model,
          listener: model.onDidChangeContent(() =>
            callbacks.current.edit(file.path, model.getValue()),
          ),
          view: null,
          reset: file.reset || 0,
        };
        models.current.set(file.path, entry);
      } else if (
        entry.reset !== (file.reset || 0) ||
        (!instance.hasTextFocus() && entry.model.getValue() !== file.value)
      ) {
        // Only explicit reloads replace a model. Reflecting React's last render during fast
        // typing can rewind characters that Monaco has already accepted.
        entry.reset = file.reset || 0;
        if (entry.model.getValue() !== file.value) entry.model.setValue(file.value);
      }
    }
    if (
      previous.current !== active ||
      instance.getModel() !== models.current.get(active || '')?.model
    ) {
      const old = models.current.get(previous.current || '');
      if (old) old.view = instance.saveViewState();
      const next = models.current.get(active || '');
      instance.setModel(next?.model || null);
      if (next?.view) instance.restoreViewState(next.view);
      previous.current = active;
    }
    instance.updateOptions({ readOnly: files.find((f) => f.path === active)?.readOnly || false });
  }, [files, active]);
  return <div ref={host} className="monaco-host" />;
}
export function CompareEditor({ disk, local }: { disk: string; local: string }) {
  const diskHost = useRef<HTMLDivElement>(null),
    localHost = useRef<HTMLDivElement>(null);
  useEffect(observeEditorTheme, []);
  useEffect(() => {
    // Independent read-only views keep comparison reliable when a modal opens/closes
    // rapidly under React's development lifecycle; no asynchronous diff job outlives it.
    const views = [
      [diskHost.current!, disk, 'Disk version'],
      [localHost.current!, local, 'Local buffer'],
    ] as const;
    const instances = views.map(([host, value, ariaLabel]) => {
      const model = monaco.editor.createModel(value, 'plaintext');
      const instance = monaco.editor.create(host, {
        model,
        theme: 'milo',
        automaticLayout: true,
        readOnly: true,
        minimap: { enabled: false },
        fontSize: 12,
        wordWrap: 'on',
        scrollBeyondLastLine: false,
        ariaLabel,
      });
      return { instance, model };
    });
    return () => {
      for (const { instance, model } of instances) {
        instance.setModel(null);
        instance.dispose();
        model.dispose();
      }
    };
  }, [disk, local]);
  return (
    <div className="compare-host" aria-label="Disk and local comparison">
      <div className="compare-column">
        <h4>Disk version</h4>
        <div ref={diskHost} />
      </div>
      <div className="compare-column">
        <h4>Your local buffer</h4>
        <div ref={localHost} />
      </div>
    </div>
  );
}
