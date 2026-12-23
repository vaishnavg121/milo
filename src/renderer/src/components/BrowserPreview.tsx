import { useEffect, useRef, useState } from 'react';
import type { PreviewState, PreviewOperations } from '../../../shared/browser';
import { request } from '../state';
import { Button } from './ui';
export function BrowserPreview({ visible, id = 'browser', onTitle }: { visible: boolean; id?: string; onTitle?: (title:string)=>void }) {
  const surface = useRef<HTMLDivElement>(null),
    [url, setURL] = useState(''),
    [state, setState] = useState<PreviewState | null>(null),
    [error, setError] = useState('');
  const addressEdited = useRef(false);
  const titleCallback = useRef(onTitle);titleCallback.current=onTitle;
  async function act(action: PreviewOperations['preview.action']['input']['action']) {
    try {
      setError('');
      setState(await request('preview.action', { id, action, ...(action === 'open' ? { url } : {}) }));
      addressEdited.current = false;
    } catch (e) {
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    if (!visible) {
      void request('preview.action', { id, action: 'hide' });
      return;
    }
    let live = true;
    const update = () => {
      if (!surface.current) return;
      const b = surface.current.getBoundingClientRect();
      void request('preview.bounds', {
        id,
        x: b.x,
        y: b.y,
        width: b.width,
        height: b.height,
        visible:
          visible &&
          !document.querySelector('dialog[open],.choice-popover,.composer-popover,[role="menu"],[data-docking]'),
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
      void request('preview.action', { id, action: 'state' })
        .then((s) => {
          if (live) {
            setState(s);
            if(s.title)titleCallback.current?.(s.title);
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
      void request('preview.action', { id, action: 'hide' });
    };
  }, [visible,id]);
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
        <Button type="button" title={state?.loading?'Stop loading':'Reload preview'} onClick={() => void act(state?.loading?'stop':'reload')}>
          {state?.loading?'✕':'↻'}
        </Button>
        <input
          aria-label="Browser preview address"
          value={url}
          onChange={(e) => {
            addressEdited.current = true;
            setURL(e.target.value);
          }}
          onFocus={(e) => e.target.select()}
          placeholder="Search Google or enter an address"
        />
        <Button type="submit">Go</Button>
        <Button
          type="button"
          title="Open preview externally"
          disabled={!state?.url}
          onClick={() => void request('link.open', { url: state!.url, external:true })}
        >
          ↗
        </Button>
      </form>
      <div className="browser-page-tools">
        <span className="browser-page-title" title={state?.title}>{state?.title || 'New browser tab'}</span>
        <Button title="Copy URL" disabled={!state?.url} onClick={()=>void request('clipboard.write',{text:state!.url})}>Copy URL</Button>
        <Button title="Zoom browser out" onClick={()=>void act('zoom-out')}>−</Button>
        <Button title="Reset browser zoom" onClick={()=>void act('zoom-reset')}>{Math.round((state?.zoom||1)*100)}%</Button>
        <Button title="Zoom browser in" onClick={()=>void act('zoom-in')}>+</Button>
      </div>
      <div className="preview-location" title={state?.url}>
        {state?.loading
          ? 'Loading…'
          : state?.url || 'Pages here cannot reach Milo, your files or your agents.'}
      </div>
      {(error || state?.error) && (
        <p className="inline-error" role="alert">
          {error || state?.error}
        </p>
      )}
      {state?.popupURL && <div className="browser-popup-notice"><span>Page requested a new tab.</span><Button onClick={()=>void act('popup')}>Open requested tab</Button></div>}
      <div className="browser-surface" ref={surface} aria-label="Isolated browser content" />
    </section>
  );
}
