import { useEffect, useRef, useState } from 'react';

const plain = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();
/** The words are already on the element, whole and readable, so a label would only cover its neighbours. */
export function alreadyReadable(el: HTMLElement, title: string) {
  if (!plain(el.innerText || '').includes(plain(title))) return false;
  return ![el, ...el.querySelectorAll<HTMLElement>('*')].some((part) => part.scrollWidth > part.clientWidth + 1 && getComputedStyle(part).overflowX !== 'visible' && part.clientWidth > 0);
}

/**
 * Milo's own labels instead of the square ones of Windows. Every element keeps its `title`; while the pointer or the
 * keyboard is on it, the title is set aside and shown here. It lies in the top layer, so that no dialog covers it.
 */
export function Hints() {
  const box = useRef<HTMLDivElement>(null);
  const [text, setText] = useState('');
  useEffect(() => {
    let el: HTMLElement | null = null;
    let title = '';
    let timer: ReturnType<typeof setTimeout>;
    const label = box.current!;
    const watch = new MutationObserver(() => {
      // React wrote a new title while the element was looked at.
      if (!el?.hasAttribute('title')) return;
      title = el.getAttribute('title') || '';
      el.removeAttribute('title');
      if (label.matches(':popover-open')) setText(title);
    });
    const leave = () => {
      clearTimeout(timer);
      watch.disconnect();
      if (el && title && !el.hasAttribute('title')) el.setAttribute('title', title);
      el = null;
      if (label.matches(':popover-open')) label.hidePopover();
    };
    const show = () => {
      if (!el?.isConnected || !title || alreadyReadable(el, title)) return;
      setText(title);
      label.textContent = title;
      label.showPopover();
      const at = el.getBoundingClientRect();
      const { width, height } = label.getBoundingClientRect();
      const under = at.bottom + 8 + height < innerHeight;
      // Web pages in Tools lie above everything, so labels there go upwards.
      const above = at.top - 8 - height > 0 && (!under || Boolean(el.closest('.dock-tabs, .browser-toolbar')));
      // In the sidebar a label under its row would cover the next one, so it goes beside the sidebar.
      const side = el.closest('.sidebar')?.getBoundingClientRect();
      if (side && side.right + 8 + width < innerWidth) {
        label.style.left = `${side.right + 8}px`;
        label.style.top = `${Math.max(8, Math.min(at.top + (at.height - height) / 2, innerHeight - height - 8))}px`;
        return;
      }
      label.style.left = `${Math.max(8, Math.min(at.left + at.width / 2 - width / 2, innerWidth - width - 8))}px`;
      label.style.top = `${above ? at.top - 8 - height : Math.min(at.bottom + 8, innerHeight - height - 8)}px`;
    };
    const enter = (target: EventTarget | null, wait: number) => {
      const next = (target as Element | null)?.closest?.<HTMLElement>('[title]') || null;
      if (el && (target === el || el.contains(target as Node)) && (!next || !el.contains(next))) return;
      leave();
      if (!next || !(next instanceof HTMLElement) || next instanceof HTMLIFrameElement) return;
      title = next.getAttribute('title') || '';
      if (!title) return;
      el = next;
      el.removeAttribute('title');
      watch.observe(el, { attributes: true, attributeFilter: ['title'] });
      timer = setTimeout(show, wait);
    };
    const over = (e: PointerEvent) => e.pointerType !== 'touch' && enter(e.target, 550);
    const focus = (e: FocusEvent) => (e.target as Element).matches?.(':focus-visible') && !(e.target as Element).matches('input, textarea, select') && enter(e.target, 700);
    const out = (e: PointerEvent) => !e.relatedTarget && leave();
    document.addEventListener('pointerover', over);
    document.addEventListener('pointerout', out);
    document.addEventListener('focusin', focus);
    document.addEventListener('focusout', leave);
    document.addEventListener('pointerdown', leave, true);
    document.addEventListener('keydown', leave, true);
    document.addEventListener('scroll', leave, true);
    return () => {
      leave();
      document.removeEventListener('pointerover', over);
      document.removeEventListener('pointerout', out);
      document.removeEventListener('focusin', focus);
      document.removeEventListener('focusout', leave);
      document.removeEventListener('pointerdown', leave, true);
      document.removeEventListener('keydown', leave, true);
      document.removeEventListener('scroll', leave, true);
    };
  }, []);
  return <div ref={box} popover="manual" className="hint" role="tooltip">{text}</div>;
}
