import { Children, isValidElement, useState, type ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import { Check, Copy, ExternalLink } from 'lucide-react';
import { request, useMilo } from '../state';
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
function CodeBlock({ children }: { children?: ReactNode }) {
  const [copied, setCopied] = useState(false);
  const { attempt } = useMilo();
  const child = Children.toArray(children).find((c) => isValidElement(c));
  const language = isValidElement<{ className?: string }>(child)
    ? child.props.className?.match(/language-([\w+-]+)/)?.[1] || 'code'
    : 'code';
  return (
    <div className="code-block">
      <div className="code-block-header">
        <span>{language}</span>
        <button
          aria-label="Copy code"
          onClick={() =>
            void attempt(async () => {
              await request('clipboard.write', { text: plain(children).replace(/\n$/, '') });
              setCopied(true);
              setTimeout(() => setCopied(false), 1800);
            })
          }
        >
          {copied ? <Check size={12} /> : <Copy size={12} />}
          {copied ? 'Copied' : 'Copy code'}
        </button>
      </div>
      <pre>{children}</pre>
    </div>
  );
}
export function Markdown({ content }: { content: string }) {
  const { attempt } = useMilo();
  return (
    <div className="markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeHighlight]}
        components={{
          pre: CodeBlock,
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
          img: ({ alt }) => (
            <span className="omitted-image">
              [Image: {alt || 'image'} — remote images are not loaded]
            </span>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
