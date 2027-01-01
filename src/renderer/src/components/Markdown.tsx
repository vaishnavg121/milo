import { Children, isValidElement, memo, useEffect, useId, useState, type ReactNode } from 'react';
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeHighlight from 'rehype-highlight';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import { Check, ChevronDown, ChevronUp, Copy, ExternalLink, FileCode, Hash } from 'lucide-react';
import { onPhone } from '../device';
import { request, useMilo } from '../state';
import { protectDollars } from '../../../shared/markdownText';
import { isRich } from '../../../shared/rich';
import { RichBlock } from './RichBlock';
import { requestOpenFile } from '../openFile';
import { WorkspaceImage } from './AgentEventView';

function plain(value: ReactNode): string {
  return Children.toArray(value)
    .map((child) =>
      typeof child === 'string' || typeof child === 'number'
        ? String(child)
        : isValidElement<{ children?: ReactNode }>(child)
          ? plain(child.props.children)
          : '',
    )
    .join('');
}

/** A path label after the language in the fence: ```ts src/app.ts or ```ts:src/app.ts or ```ts title="src/app.ts". */
function fenceFile(meta: string | undefined, className: string | undefined) {
  const fromMeta = meta?.match(/(?:title|file|path)="([^"]+)"/)?.[1] || meta?.trim().split(/\s+/)[0];
  const fromLang = className?.match(/language-[\w+-]+:([^\s]+)/)?.[1];
  const candidate = fromLang || fromMeta || '';
  // Only something that looks like a relative file path (no protocol, no drive, no parent hops).
  return /^[\w.@/-]+\.[\w]+$/.test(candidate) && !candidate.includes('..') ? candidate : null;
}

const COLLAPSE_AFTER = 40;

function CodeBlock({ children, node }: { children?: ReactNode; node?: any }) {
  const [copied, setCopied] = useState(false);
  const [numbers, setNumbers] = useState(false);
  const { attempt } = useMilo();
  const child = Children.toArray(children).find((c) => isValidElement(c));
  const className = isValidElement<{ className?: string }>(child) ? child.props.className : undefined;
  const language = className?.match(/language-([\w+-]+)/)?.[1] || '';
  const text = plain(children).replace(/\n$/, '');
  const lines = text.split('\n');
  const [open, setOpen] = useState(lines.length <= COLLAPSE_AFTER);
  const file = fenceFile(node?.children?.[0]?.data?.meta ?? node?.children?.[0]?.properties?.dataMeta, className);
  if (language === 'mermaid') return <MermaidBlock source={text} />;
  if (isRich(language)) return <RichBlock kind={language} source={text} Text={Markdown} />;
  // Very small snippets get no toolbar.
  const copy = () =>
    void attempt(async () => {
      await request('clipboard.write', { text });
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  // Very small snippets: no header bar, just a quiet copy button on hover or focus.
  if (lines.length <= 2 && text.length < 120 && !file)
    return (
      <div className="code-inline-wrap">
        <pre className="code-inline-block">{children}</pre>
        <button type="button" className="code-inline-copy" aria-label="Copy code" onClick={copy}>
          {copied ? <Check size={12} /> : <Copy size={12} />}
        </button>
      </div>
    );
  return (
    <div className={`code-block${numbers ? ' with-numbers' : ''}${open ? '' : ' is-collapsed'}`}>
      <div className="code-block-header">
        <span className="code-block-label">
          {file ? (
            <>
              <FileCode size={12} /> {file}
            </>
          ) : (
            language || 'code'
          )}
          <small>{lines.length} line{lines.length === 1 ? '' : 's'}</small>
        </span>
        <span className="code-block-actions">
          {file && (
            <button type="button" aria-label={`Open ${file} in the editor`} onClick={() => requestOpenFile(file)}>
              Open
            </button>
          )}
          <button type="button" aria-label="Line numbers" aria-pressed={numbers} onClick={() => setNumbers((v) => !v)}>
            <Hash size={12} />
          </button>
          <button
            type="button"
            aria-label="Copy code"
            onClick={copy}
          >
            {copied ? <Check size={12} /> : <Copy size={12} />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </span>
      </div>
      <pre style={numbers ? ({ '--line-digits': String(lines.length).length } as never) : undefined}>
        {numbers ? (
          <code className={className}>
            {lines.map((l, i) => (
              <span key={i} className="code-line" data-line={i + 1}>
                {l}
                {'\n'}
              </span>
            ))}
          </code>
        ) : (
          children
        )}
      </pre>
      {lines.length > COLLAPSE_AFTER && (
        <button type="button" className="code-block-toggle" onClick={() => setOpen((v) => !v)}>
          {open ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          {open ? 'Show less' : `Show all ${lines.length} lines`}
        </button>
      )}
    </div>
  );
}

let mermaidReady: Promise<typeof import('mermaid').default> | null = null;
/** Mermaid in strict mode: no HTML labels, no click handlers, sanitized SVG; agent output never runs script. */
function loadMermaid() {
  mermaidReady ||= import('mermaid').then((m) => {
    const dark = document.documentElement.dataset.theme !== 'light';
    m.default.initialize({ startOnLoad: false, securityLevel: 'strict', theme: dark ? 'dark' : 'neutral', htmlLabels: false, flowchart: { htmlLabels: false } });
    return m.default;
  });
  return mermaidReady;
}

function MermaidBlock({ source }: { source: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [svg, setSvg] = useState('');
  const [error, setError] = useState('');
  const [showSource, setShowSource] = useState(false);
  useEffect(() => {
    let live = true;
    if (source.length > 50_000) {
      setError('This diagram is too large to draw (over 50,000 characters).');
      return;
    }
    void loadMermaid()
      .then(async (mermaid) => {
        await mermaid.parse(source);
        const { svg } = await mermaid.render(`mmd${id}`, source);
        if (live) setSvg(svg);
      })
      .catch((e) => live && setError(String((e as Error)?.message || e).split('\n')[0].slice(0, 300)));
    return () => void (live = false);
  }, [source]);
  return (
    <figure className="diagram-block">
      {svg ? (
        <div className="diagram-svg" role="img" aria-label="Diagram" dangerouslySetInnerHTML={{ __html: svg }} />
      ) : error ? (
        <p className="event-image-missing" role="note">
          This diagram could not be drawn: {error}
        </p>
      ) : (
        <p className="muted">Drawing diagram…</p>
      )}
      <figcaption>
        <button type="button" className="code-block-toggle" onClick={() => setShowSource((v) => !v)}>
          {showSource ? 'Hide source' : 'Show source'}
        </button>
      </figcaption>
      {(showSource || error) && <pre className="diagram-source">{source}</pre>}
    </figure>
  );
}

/** A local image reference: shown only from inside the open folder; remote images are never fetched. */
function MarkdownImage({ src, alt }: { src?: string; alt?: string }) {
  if (!src) return null;
  if (/^(https?:|data:|file:|\/\/)/i.test(src))
    return (
      <span className="omitted-image">
        [Image: {alt || 'image'} — {/^https?:/i.test(src) ? 'remote images are not loaded' : 'not shown'}]
      </span>
    );
  return <WorkspaceImage path={decodeURI(src)} caption={alt || undefined} />;
}

const plugins = { remark: [remarkGfm, remarkMath], rehype: [[rehypeKatex, { throwOnError: false, strict: 'ignore', trust: false, maxSize: 50, maxExpand: 200 }], rehypeHighlight] as any };

/** The phone opens files that an agent names, also with a Windows path, which is otherwise taken for an unknown kind of address. */
const withFiles = (url: string, key: string) => (onPhone && key === 'href' && /^([a-z]:([\\/]|%5C)|file:)/i.test(url) ? url : defaultUrlTransform(url));

function MarkdownView({ content }: { content: string }) {
  const { attempt } = useMilo();
  return (
    <div className="markdown">
      <ReactMarkdown
        remarkPlugins={plugins.remark}
        rehypePlugins={plugins.rehype}
        urlTransform={withFiles}
        components={{
          pre: CodeBlock as never,
          table: ({ children }) => (
            <div className="markdown-table">
              <table>{children}</table>
            </div>
          ),
          a: ({ href, children }) => (
            <button
              className="markdown-link"
              title={href}
              disabled={!href}
              onClick={() =>
                void attempt(async () => {
                  await request('link.open', { url: href! });
                })
              }
            >
              {children}
              <ExternalLink size={10} />
            </button>
          ),
          img: ({ src, alt }) => <MarkdownImage src={typeof src === 'string' ? src : undefined} alt={alt} />,
        }}
      >
        {protectDollars(content)}
      </ReactMarkdown>
    </div>
  );
}

/** Raw HTML in agent output is never rendered (react-markdown escapes it); content is re-parsed only when it changes. */
export const Markdown = memo(MarkdownView);
