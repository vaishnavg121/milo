import { ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { onPhone } from '../device';
import { PickSheet } from './PickMenu';
export function ChoiceSelect({
  label,
  value,
  options,
  disabled,
  below,
  showIcon,
  none,
  change,
}: {
  label: string;
  value: string;
  options: { id: string; label: string; icon?: ReactNode; /** A short addition at the end of the row, such as a number. */ note?: string }[];
  disabled?: boolean;
  /** Opens downwards when there is room, instead of upwards. */
  below?: boolean;
  /** The button shows the icon of the choice too. */
  showIcon?: boolean;
  /** What the button says while nothing in the list is chosen. */
  none?: string;
  change: (id: string) => void;
}) {
  const button = useRef<HTMLButtonElement>(null),
    list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false),
    [position, setPosition] = useState({ left: 0, top: 0, width: 160, maxHeight: 250 }),
    [index, setIndex] = useState(0);
  const chosen = options.find((o) => o.id === value);
  function close() {
    setOpen(false);
    button.current?.focus();
  }
  function show() {
    const b = button.current!.getBoundingClientRect();
    const height = Math.min(260, options.length * 39 + 12);
    const above = b.top > height + 12 && !(below && innerHeight - b.bottom > height + 16);
    setPosition({
      left: Math.max(8, Math.min(b.left, innerWidth - 220)),
      top: above ? Math.max(8, b.top - height - 5) : b.bottom + 5,
      width: Math.max(170, Math.min(210, b.width)),
      maxHeight: above ? Math.min(height, b.top - 16) : innerHeight - b.bottom - 16,
    });
    setIndex(
      Math.max(
        0,
        options.findIndex((o) => o.id === value),
      ),
    );
    setOpen(true);
  }
  useEffect(() => {
    if (!open || onPhone) return;
    list.current?.focus();
    const dismiss = (e: PointerEvent) => {
      if (!list.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node))
        setOpen(false);
    };
    const resize = () => setOpen(false);
    document.addEventListener('pointerdown', dismiss);
    window.addEventListener('resize', resize);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      window.removeEventListener('resize', resize);
    };
  }, [open]);
  useEffect(() => {
    list.current?.querySelectorAll('[role=option]')[index]?.scrollIntoView({ block: 'nearest' });
  }, [index]);
  return (
    <>
      <button
        ref={button}
        type="button"
        className="choice-select"
        aria-label={showIcon ? `${label}: ${chosen?.label || none || ''}` : label}
        aria-haspopup="listbox"
        aria-expanded={open}
        data-value={value}
        disabled={disabled}
        onClick={() => (open ? close() : show())}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            show();
          }
        }}
      >
        {showIcon ? <span className="choice-label">{chosen?.icon}{chosen?.label || none || label}</span> : chosen?.label || none || label}
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      {open && onPhone && <PickSheet label={label} value={value} groups={[{ items: options }]} choose={change} close={close} />}
      {open && !onPhone &&
        createPortal(
          <div
            ref={list}
            role="listbox"
            aria-label={label}
            tabIndex={-1}
            className="choice-popover"
            style={{ position: 'fixed', ...position }}
            onKeyDown={(e) => {
              if (e.key === 'Escape' || e.key === 'Tab') {
                if (e.key === 'Escape') e.preventDefault();
                close();
              } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
                e.preventDefault();
                setIndex((i) =>
                  e.key === 'Home'
                    ? 0
                    : e.key === 'End'
                      ? options.length - 1
                      : (i + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length,
                );
              } else if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                change(options[index].id);
                close();
              }
            }}
          >
            {options.map((o, i) => (
              <button
                type="button"
                key={o.id}
                role="option"
                aria-selected={value === o.id}
                data-value={o.id}
                className={i === index ? 'highlighted' : ''}
                onPointerMove={() => setIndex(i)}
                onClick={() => {
                  change(o.id);
                  close();
                }}
              >
                {o.icon || o.note !== undefined ? <span className="choice-label">{o.icon}{o.label}</span> : o.label}
                {o.note !== undefined && <small aria-hidden="true">{o.note}</small>}
                {value === o.id && <span>✓</span>}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
