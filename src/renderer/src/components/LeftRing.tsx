import { AlignLeft, Zap } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { leftTone, whole } from '../../../shared/contextView';
import { ComposerPopover } from './ComposerPopover';

/** The ring is ten blocks, like the dinosaur is made of blocks: each stands for a tenth, and the last one can be cut short. */
const blocks = (left: number) => Array.from({ length: 10 }, (_, i) => { const on = Math.min(10, Math.max(0, left - i * 10)) * 0.78; return `${on} ${10 - on}`; }).join(' ');
/** When a limit starts anew: the time, and the day where it is not today. */
export const again = (iso: string) => {
  const at = new Date(iso);
  const time = at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return at.toDateString() === new Date().toDateString() ? time : `${at.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })}, ${time}`;
};

/** The same as a bar, with words: as long as what is left, in the ring's colour. */
export function Meter({ name, left, text }: { name: string; left: number | null; text: string }) {
  return (
    <div className="model-fact">
      <span className="fact-name">{name}</span>
      <div className="fact-meter">
        {left !== null && (
          <span className="meter" data-tone={leftTone(left)} role="meter" aria-label={`${name}, left`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={whole(left)}>
            {whole(left) > 0 && <i style={{ width: `${whole(left)}%` }} />}
          </span>
        )}
        <small>{text}</small>
      </div>
    </div>
  );
}

/**
 * A ring beside the model's name: all its blocks are lit while everything is left, and they go out as it is used up.
 * Green, then yellow, then red with its number. The bolt is the account's plan, the lines are the conversation's context. A tap says more.
 */
export function LeftRing({ of, left, children }: { of: 'plan' | 'context'; /** In percent; null: not known yet. */ left: number | null; children: ReactNode }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const title = of === 'plan' ? 'Plan usage' : 'Context usage';
  const tone = left === null ? 'unknown' : leftTone(left);
  const says = left === null ? 'Not known yet' : `${whole(left)}% left`;
  const Icon = of === 'plan' ? Zap : AlignLeft;
  return (
    <>
      <button
        type="button"
        className={`left-ring ${of === 'plan' ? 'plan-usage' : 'cli-usage'}`}
        data-tone={tone}
        aria-label={title}
        aria-description={says}
        title={`${title}: ${says.toLowerCase()}`}
        aria-haspopup="dialog"
        aria-expanded={Boolean(anchor)}
        onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}
      >
        <span className="left-ring-face">
          <svg viewBox="0 0 28 28" aria-hidden="true">
            <circle cx="14" cy="14" r="11.5" pathLength={100} className="left-track" strokeDasharray={blocks(100)} transform="rotate(-86 14 14)" />
            {left !== null && whole(left) > 0 && <circle cx="14" cy="14" r="11.5" pathLength={100} className="left-arc" strokeDasharray={blocks(whole(left))} transform="rotate(-86 14 14)" />}
          </svg>
          <Icon size={11} strokeWidth={2.4} aria-hidden="true" />
        </span>
        {tone === 'danger' && <b>{whole(left!)}%</b>}
      </button>
      {anchor && (
        <ComposerPopover anchor={anchor} close={() => setAnchor(null)} title={title}>
          {children}
        </ComposerPopover>
      )}
    </>
  );
}
