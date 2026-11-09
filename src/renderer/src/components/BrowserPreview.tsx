import { useEffect, useRef, useState } from 'react';
import type { PreviewState } from '../../../shared/browser';
import { request } from '../state';
import { Button } from './ui';
export function BrowserPreview({ visible }: { visible: boolean }) {
  const surface = useRef<HTMLDivElement>(null),
    [url, setURL] = useState('http://localhost:3000'),
    [state, setState] = useState<PreviewState | null>(null),
    [error, setError] = useState('');
  const addressEdited = useRef(false);
  async function act(action: 'open' | 'back' | 'forward' | 'reload') {
    try {
      setError('');
      setState(await request('preview.action', { action, ...(action === 'open' ? { url } : {}) }));
      addressEdited.current = false;
    } catch (e) {
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    if (!visible) {
      void request('preview.action', { action: 'hide' });
      return;
    }
    let live = true;
    const update = () => {
      if (!surface.current) return;
      const b = surface.current.getBoundingClientRect();
      void request('preview.bounds', {
        x: b.x,
        y: b.y,
        width: b.width,
        height: b.height,
        visible:
          visible &&
          !document.querySelector('dialog[open],.choice-popover,.composer-popover,[data-docking]'),
      }).catch(() => {});
    };
    const resize = new ResizeObserver(update),
      modal = new MutationObserver(update);
    resize.observe(surface.current!);
    modal.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['open', 'data-docking'],
    });
    const timer = setInterval(() => {
      void request('preview.action', { action: 'state' })
        .then((s) => {
          if (live) {
            setState(s);
            if (s.url && !addressEdited.current) setURL(s.url);
            update();
          }
        })
        .catch(() => {});
    }, 600);
    window.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    update();
    return () => {
      live = false;
      clearInterval(timer);
      resize.disconnect();
      modal.disconnect();
      window.removeEventListener('scroll', update, true);
      window.removeEventListener('resize', update);
      void request('preview.action', { action: 'hide' });
    };
  }, [visible]);
  return (
    <section className="browser-panel">
      <form
        className="browser-controls"
        onSubmit={(e) => {
          e.preventDefault();
          void act('open');
        }}
      >
        <Button
          type="button"
          disabled={!state?.canBack}
          title="Back"
          onClick={() => void act('back')}
        >
          ←
        </Button>
        <Button
          type="button"
          disabled={!state?.canForward}
          title="Forward"
          onClick={() => void act('forward')}
        >
          →
        </Button>
        <Button type="button" title="Reload preview" onClick={() => void act('reload')}>
          ↻
        </Button>
        <input
          aria-label="Browser preview address"
          value={url}
          onChange={(e) => {
            addressEdited.current = true;
            setURL(e.target.value);
          }}
          placeholder="https://… or localhost"
        />
        <Button type="submit">Go</Button>
        <Button
          type="button"
          title="Open preview externally"
          disabled={!state?.url}
          onClick={() => void request('link.open', { url: state!.url })}
        >
          ↗
        </Button>
      </form>
      <div className="preview-location" title={state?.url}>
        {state?.loading
          ? 'Loading…'
          : state?.url || 'Enter a URL to preview. Remote pages have no Milo privileges.'}
      </div>
      {(error || state?.error) && (
        <p className="inline-error" role="alert">
          {error || state?.error}
        </p>
      )}
      <div className="browser-surface" ref={surface} aria-label="Isolated browser content" />
    </section>
  );
}
