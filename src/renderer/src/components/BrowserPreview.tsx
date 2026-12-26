import { useEffect, useRef, useState } from 'react';
import type { PreviewState, PreviewOperations } from '../../../shared/browser';
import { request } from '../state';
import { ArrowLeft, ArrowRight, Copy, ExternalLink, RotateCw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { Button } from './ui';
import { MoreMenu } from './MoreMenu';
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
    let covered = false;
    let picturing = false;
    const picture = (image: string | null) => {
      if (surface.current) surface.current.style.backgroundImage = image ? `url("${image}")` : '';
    };
    const update = () => {
      if (!surface.current) return;
      const over = Boolean(document.querySelector('dialog[open],.choice-popover,.composer-popover,[role="menu"],[data-docking]'));
      if (over !== covered) {
        covered = over;
        if (over) {
          // The page only goes away once its picture is there, so nothing flashes.
          picturing = true;
          const late = new Promise<null>((done) => setTimeout(done, 250, null));
          void Promise.race([request('preview.picture', { id }).catch(() => null), late]).then((image) => {
            picturing = false;
            if (!live) return;
            if (covered) picture(image);
            update();
          });
        } else setTimeout(() => live && !covered && picture(null), 200);
      }
      const b = surface.current.getBoundingClientRect();
      void request('preview.bounds', {
        id,
        x: b.x,
        y: b.y,
        width: b.width,
        height: b.height,
        visible: visible && (!covered || picturing),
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
        .catch((e) => live && setError((e as Error).message));
    }, 600);
    window.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    update();
    return () => {
      live = false;
      picture(null);
      clearInterval(timer);
      resize.disconnect();
      modal.disconnect();
      window.removeEventListener('scroll', update, true);
      window.removeEventListener('resize', update);
      void request('preview.action', { id, action: 'hide' });
    };
  }, [visible,id]);
  /** The page itself, not a sign-in page: the normal browser may already be signed in. */
  const openOutside = () => void request('link.open', { url: state!.url, external: true }).catch((e) => setError((e as Error).message));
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
          <ArrowLeft size={15} aria-hidden="true" />
        </Button>
        <Button
          type="button"
          disabled={!state?.canForward}
          title="Forward"
          onClick={() => void act('forward')}
        >
          <ArrowRight size={15} aria-hidden="true" />
        </Button>
        <Button type="button" title={state?.loading?'Stop loading':'Reload preview'} onClick={() => void act(state?.loading?'stop':'reload')}>
          {state?.loading ? <X size={15} aria-hidden="true" /> : <RotateCw size={14} aria-hidden="true" />}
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
        {state && Math.round(state.zoom * 100) !== 100 && (
          <Button type="button" title="Reset browser zoom" onClick={() => void act('zoom-reset')}>{Math.round(state.zoom * 100)}%</Button>
        )}
        <MoreMenu
          label="Browser actions"
          note="Pages here cannot reach Milo, your files or your agents."
          items={[
            { label: 'Copy URL', icon: <Copy size={15} aria-hidden="true" />, disabled: !state?.url, action: () => void request('clipboard.write', { text: state!.url }) },
            { label: 'Open in my browser', icon: <ExternalLink size={15} aria-hidden="true" />, disabled: !state?.url, action: openOutside },
            { label: 'Zoom in', icon: <ZoomIn size={15} aria-hidden="true" />, hint: 'Ctrl +', action: () => void act('zoom-in') },
            { label: 'Zoom out', icon: <ZoomOut size={15} aria-hidden="true" />, hint: 'Ctrl −', action: () => void act('zoom-out') },
          ]}
        />
        {state?.loading && <span className="browser-loading" role="progressbar" aria-label="Loading page" />}
      </form>
      {(error || state?.error) && (
        <div className="browser-notice is-error" role="alert">
          <span>{error || state?.error}</span>
          <button type="button" aria-label="Dismiss message" title="Dismiss" onClick={() => void act('dismiss')}><X size={14} aria-hidden="true" /></button>
        </div>
      )}
      {state?.popupURL && <div className="browser-popup-notice"><span>Page requested a new tab.</span><Button onClick={()=>void act('popup')}>Open requested tab</Button></div>}
      <div className="browser-surface" ref={surface} aria-label="Isolated browser content" />
    </section>
  );
}
