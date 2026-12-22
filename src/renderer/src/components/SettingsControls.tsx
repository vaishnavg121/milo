import type { ReactNode } from 'react';
export function SettingsGroup({
  title,
  description,
  children,
  id,
}: {
  title: string;
  description?: string;
  children?: ReactNode;
  id?: string;
}) {
  return (
    <section className="control-group" id={id} tabIndex={-1}>
      <h2>{title}</h2>
      {description && <p className="group-description">{description}</p>}
      {children && <div className="control-card">{children}</div>}
    </section>
  );
}
export function SettingsRow({
  title,
  description,
  children,
  id,
}: {
  title: string;
  description?: string;
  children?: ReactNode;
  id?: string;
}) {
  return (
    <div className="control-row" id={id} tabIndex={-1}>
      <div className="control-label">
        <h3>{title}</h3>
        {description && <p>{description}</p>}
      </div>
      <div className="control-value">{children}</div>
    </div>
  );
}
