import { useRef } from 'react';
export function ResizeHandle({
  label,
  axis,
  value,
  min,
  max,
  change,
  commit,
  measure,
  className = '',
}: {
  label: string;
  axis: 'x' | 'y';
  value: number;
  min: number;
  max: number;
  change: (v: number) => void;
  commit: () => void;
  measure: (client: number) => number;
  className?: string;
}) {
  const dragging = useRef(false);
  const clamp = (v: number) => Math.max(min, Math.min(max, v));
  return (
    <div
      role="separator"
      tabIndex={0}
      aria-label={label}
      aria-orientation={axis === 'x' ? 'vertical' : 'horizontal'}
      aria-valuenow={Math.round(value)}
      aria-valuemin={min}
      aria-valuemax={max}
      className={`resize-handle ${axis === 'y' ? 'horizontal' : 'vertical'} ${className}`}
      onPointerDown={(e) => {
        dragging.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (dragging.current) change(clamp(measure(axis === 'x' ? e.clientX : e.clientY)));
      }}
      onPointerUp={() => {
        dragging.current = false;
        commit();
      }}
      onPointerCancel={() => {
        dragging.current = false;
        commit();
      }}
      onKeyDown={(e) => {
        if (['ArrowLeft', 'ArrowUp', 'ArrowDown', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
          e.preventDefault();
          change(
            e.key === 'Home'
              ? min
              : e.key === 'End'
                ? max
                : clamp(value + (['ArrowLeft', 'ArrowUp'].includes(e.key) ? -2 : 2)),
          );
          commit();
        }
      }}
    />
  );
}
