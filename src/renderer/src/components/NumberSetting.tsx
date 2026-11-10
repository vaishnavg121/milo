import { useEffect, useState } from 'react';
export function NumberSetting({
  label,
  value,
  min,
  max,
  change,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  change: (value: number) => void;
}) {
  const [text, setText] = useState(String(value)),
    [error, setError] = useState('');
  useEffect(() => setText(String(value)), [value]);
  function commit() {
    const n = Number(text);
    if (!text.trim() || !Number.isInteger(n) || n < min || n > max) {
      setError(`Enter a whole number from ${min} to ${max}.`);
      return;
    }
    setError('');
    if (n !== value) change(n);
  }
  return (
    <div className="number-setting">
      <input
        aria-label={label}
        aria-invalid={Boolean(error)}
        type="number"
        min={min}
        max={max}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setError('');
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commit();
          }
        }}
      />
      {error && <small role="alert">{error}</small>}
    </div>
  );
}
