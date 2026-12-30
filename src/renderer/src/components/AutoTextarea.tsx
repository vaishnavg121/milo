import { useLayoutEffect, useRef, type TextareaHTMLAttributes } from 'react';
import { onPhone } from '../device';
import { useMilo } from '../state';
/** A message box: it grows with its text, Enter sends (unless switched off in Settings), Shift+Enter makes a new line. */
export function AutoTextarea({ onKeyDown, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const { data } = useMilo();
  const fit = () => {
    const node = ref.current;
    if (!node) return;
    node.style.height = 'auto';
    // A phone is high, and its style says how much of that a message may have.
    node.style.height = `${Math.min(onPhone ? 320 : 160, Math.max(42, node.scrollHeight))}px`;
  };
  useLayoutEffect(fit, [props.value]);
  // The same text takes more or fewer lines when the box gets another width.
  useLayoutEffect(() => {
    let width = ref.current!.clientWidth;
    const watch = new ResizeObserver(() => {
      if (!ref.current || ref.current.clientWidth === width) return;
      width = ref.current.clientWidth;
      fit();
    });
    watch.observe(ref.current!);
    return () => watch.disconnect();
  }, []);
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
