import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';

interface CardProps {
  children: ReactNode;
  className?: string;
}

export function Card({ children, className = '' }: CardProps) {
  return <section className={`card ${className}`.trim()}>{children}</section>;
}

type BadgeTone = 'sample' | 'info' | 'success' | 'placeholder';

export function StatusBadge({
  tone = 'info',
  icon,
  children,
}: {
  tone?: BadgeTone;
  icon?: IconName;
  children: ReactNode;
}) {
  return (
    <span className={`badge badge-${tone}`}>
      {icon ? <Icon name={icon} size={14} /> : null}
      <span>{children}</span>
    </span>
  );
}

type AlertTone = 'info' | 'warning' | 'error' | 'success';

export function AlertBanner({
  tone = 'info',
  title,
  children,
  role = tone === 'error' ? 'alert' : 'status',
}: {
  tone?: AlertTone;
  title?: string;
  children: ReactNode;
  role?: 'alert' | 'status';
}) {
  const iconName: IconName =
    tone === 'success' ? 'check' : tone === 'info' ? 'offline' : 'alert';

  return (
    <div className={`alert alert-${tone}`} role={role}>
      <span style={{ flexShrink: 0, marginTop: 2 }}>
        <Icon name={iconName} size={20} />
      </span>
      <div>
        {title ? <p className="alert-title">{title}</p> : null}
        <div className="alert-body">{children}</div>
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: IconName;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <Card className="section-stack">
      <div style={{ textAlign: 'center', padding: '1rem 0.5rem' }}>
        <div
          style={{
            width: 56,
            height: 56,
            margin: '0 auto 0.75rem',
            borderRadius: '16px',
            background: 'var(--color-primary-soft)',
            color: 'var(--color-primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name={icon} size={28} />
        </div>
        <h3 style={{ margin: '0 0 0.35rem', fontSize: 'var(--font-size-lg)' }}>{title}</h3>
        <p
          style={{
            margin: '0 auto 1rem',
            maxWidth: 420,
            color: 'var(--color-text-muted)',
            fontSize: 'var(--font-size-sm)',
          }}
        >
          {description}
        </p>
        {action}
      </div>
    </Card>
  );
}

export function ModalConfirm({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const titleId = useId();
  const actionsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement;
    actionsRef.current?.querySelector('button')?.focus();
    return () => {
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby={titleId}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          onCancel();
        } else if (event.key === 'Tab') {
          const [cancel, confirm] = actionsRef.current?.querySelectorAll('button') ?? [];
          const closingCycle = event.shiftKey ? event.target === cancel : event.target === confirm;
          if (!closingCycle) return;
          event.preventDefault();
          (event.shiftKey ? confirm : cancel)?.focus();
        }
      }}>
      <div className="modal-card section-stack">
        <h3 id={titleId} style={{ margin: 0, fontSize: 'var(--font-size-lg)' }}>
          {title}
        </h3>
        <p style={{ margin: 0, color: 'var(--color-text-secondary)', fontSize: 'var(--font-size-sm)' }}>
          {description}
        </p>
        <div ref={actionsRef} className="btn-row" style={{ justifyContent: 'flex-end' }}>
          <Button variant="outline" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button variant="danger" onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
