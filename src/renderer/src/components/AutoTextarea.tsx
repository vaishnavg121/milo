import { useLayoutEffect, useRef, type TextareaHTMLAttributes } from 'react';
export function AutoTextarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    node.style.height = 'auto';
    node.style.height = `${Math.min(160, Math.max(42, node.scrollHeight))}px`;
  }, [props.value]);
  return <textarea {...props} ref={ref} rows={1} />;
}
