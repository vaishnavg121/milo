import { useLayoutEffect, useRef, type TextareaHTMLAttributes } from 'react';
import { useMilo } from '../state';
/** A message box: it grows with its text, Enter sends (unless switched off in Settings), Shift+Enter makes a new line. */
export function AutoTextarea({ onKeyDown, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const { data } = useMilo();
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    node.style.height = 'auto';
    node.style.height = `${Math.min(160, Math.max(42, node.scrollHeight))}px`;
  }, [props.value]);
  return (
    <textarea
      {...props}
      ref={ref}
      rows={1}
      onKeyDown={(e) => {
        onKeyDown?.(e);
        if (e.defaultPrevented || e.key !== 'Enter' || e.nativeEvent.isComposing) return;
        if (!e.ctrlKey && (!data.preferences.sendWithEnter || e.shiftKey)) return;
        e.preventDefault();
        // The same as a click on Send: nothing happens while that button is off or the agent still works.
        if (!e.repeat) e.currentTarget.form?.querySelector<HTMLButtonElement>('button:not([type="button"])')?.click();
      }}
    />
  );
}
