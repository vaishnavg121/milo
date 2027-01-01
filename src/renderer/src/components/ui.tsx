import { Component, useEffect, useRef, type ReactNode, type ButtonHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, ArrowRight, X } from 'lucide-react';
import { LOGO, LOGO_FIXED, LOGO_HEIGHT, LOGO_WIDTH } from '../../../shared/logo';
export function Button({
  children,
  variant = 'secondary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
}) {
  return (
    <button className={`button button-${variant} ${className}`} {...props}>
      {children}
    </button>
  );
}
export function IconButton({
  children,
  label,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; ref?: React.Ref<HTMLButtonElement> }) {
  return (
    <button className={className ? `icon-button ${className}` : 'icon-button'} aria-label={label} title={label} {...props}>
      {children}
    </button>
  );
}
/** Before a theme is there, Milo is green. */
const BRAND = { ...LOGO_FIXED, g: 'var(--milo-body, #6ebe8a)', d: 'var(--milo-shade, #459664)', l: 'var(--milo-belly, #c8f2d4)', s: 'var(--milo-spikes, #9cc8d5)' };
export function Brand({ size = 36, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      className={`brand-mark ${className}`}
      width={size}
      height={size}
      viewBox={`0 0 ${LOGO_WIDTH} ${LOGO_HEIGHT}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label="Milo"
    >
      {LOGO.map(({ ink, ...box }) => <rect key={`${box.x} ${box.y}`} {...box} height={1} fill={BRAND[ink]} />)}
    </svg>
  );
}
export function Empty({
  icon,
  title,
  children,
  action,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-symbol">{icon}</span>
      <h3>{title}</h3>
      <p>{children}</p>
      {action}
    </div>
  );
}
export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <header className="page-heading">
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action}
    </header>
  );
}
export function Dialog({
  title,
  children,
  close,
  wide = false,
  className = '',
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  wide?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    const onCancel = (e: Event) => {
      e.preventDefault();
      closeRef.current();
    };
    dialog.addEventListener('cancel', onCancel);
    return () => {
      dialog.removeEventListener('cancel', onCancel);
      dialog.close();
    };
  }, []);
  // At the end of the page: inside a settings page its own margins would push the dialog into a corner.
  return createPortal(
    <dialog
      ref={ref}
      className={`dialog ${wide ? 'dialog-wide' : ''} ${className}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      aria-label={title}
    >
      <div className="dialog-header">
        <div>
          <h2>{title}</h2>
        </div>
        <IconButton label="Close dialog" onClick={close}>
          <X size={18} />
        </IconButton>
      </div>
      {children}
    </dialog>,
    document.body,
  );
}
export function SectionHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="section-heading">
      <h2>{title}</h2>
      {children}
    </div>
  );
}
export function ArrowLink({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button className="arrow-link" onClick={onClick}>
      {children}
      <ArrowRight size={13} />
    </button>
  );
}
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: boolean }> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    return this.state.error ? (
      <div className="fatal-error">
        <AlertCircle size={30} />
        <h1>Something interrupted this view.</h1>
        <p>Your saved data is safe. Reopen Milo to restore the workspace.</p>
        <Button onClick={() => location.reload()}>Reload interface</Button>
      </div>
    ) : (
      this.props.children
    );
  }
}
