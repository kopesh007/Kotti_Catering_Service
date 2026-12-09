import { useState, type FormEvent } from 'react';
import { TA } from '../../i18n/ta';
import { Button } from '../ui/Button';
import { AlertBanner, Card } from '../ui/Card';
import { TextField } from '../ui/FormFields';
import { Icon, type IconName } from '../ui/Icon';

function AdminAuthHeading({ title, description, icon = 'lock' }: {
  title: string;
  description: string;
  icon?: IconName;
}) {
  return (
    <div className="admin-auth-heading">
      <span className="admin-auth-icon"><Icon name={icon} size={23} /></span>
      <h2>{title}</h2>
      <p>{description}</p>
    </div>
  );
}

function AdminPasswordField(props: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  error?: string;
  autoComplete: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <TextField {...props} icon="lock" type={visible ? 'text' : 'password'} required
      inputAction={
        <button className="admin-password-toggle" type="button" aria-controls={props.id}
          onClick={() => setVisible((current) => !current)}>
          {visible ? TA.admin.hidePassword : TA.admin.showPassword}
        </button>
      }
    />
  );
}

export function AdminEmailLoginForm({
  onSubmit,
  setup = false,
  acceptsBusinessId = false,
}: {
  setup?: boolean;
  acceptsBusinessId?: boolean;
  onSubmit: (email: string, password: string) => Promise<{ error: string | null }> | { error: string | null };
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [emailError, setEmailError] = useState<string | undefined>(undefined);
  const [passwordError, setPasswordError] = useState<string | undefined>(undefined);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    const trimmedEmail = email.trim();
    const trimmedPassword = password.trim();

    let nextEmailErr: string | undefined;
    let nextPasswordErr: string | undefined;

    if (!trimmedEmail) {
      nextEmailErr = acceptsBusinessId ? TA.cloud.adminIdRequired : TA.admin.errors.emailRequired;
    } else if (acceptsBusinessId ? trimmedEmail.toLowerCase() !== 'admin@kotti'
      : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextEmailErr = acceptsBusinessId ? TA.cloud.adminIdInvalid : TA.admin.errors.emailInvalid;
    }

    if (!trimmedPassword) {
      nextPasswordErr = TA.admin.errors.passwordRequired;
    } else if (trimmedPassword.length < 6) {
      nextPasswordErr = TA.admin.errors.passwordTooShort;
    }

    setEmailError(nextEmailErr);
    setPasswordError(nextPasswordErr);
    if (nextEmailErr || nextPasswordErr) return;

    if (setup && trimmedPassword !== confirm.trim()) {
      setFormError(TA.admin.errors.pinMismatch);
      return;
    }
    setFormError(null);
    setIsSubmitting(true);
    try {
      const result = await onSubmit(trimmedEmail, trimmedPassword);
      if (result.error) setFormError(result.error);
    } catch {
      setFormError(TA.admin.accountSetupFailed);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card className="section-stack admin-auth-form">
      <AdminAuthHeading
        title={setup ? TA.admin.accountSetup : TA.admin.loginTitle}
        description={setup ? TA.admin.accountSetupHelp : acceptsBusinessId ? TA.cloud.adminLoginHelp : TA.admin.loginSubtitle}
        icon={setup ? 'shield' : 'lock'}
      />

      {formError ? <AlertBanner tone="error">{formError}</AlertBanner> : null}

      <form onSubmit={handleSubmit} className="section-stack" noValidate>
        <TextField
          id="admin-login-email"
          label={acceptsBusinessId ? TA.cloud.adminIdLabel : TA.admin.loginEmailLabel}
          icon="user"
          type={acceptsBusinessId ? 'text' : 'email'}
          required
          value={email}
          onChange={(val) => {
            setEmail(val);
            if (emailError) setEmailError(undefined);
          }}
          placeholder={acceptsBusinessId ? undefined : TA.admin.loginEmailPlaceholder}
          error={emailError}
          autoComplete={acceptsBusinessId ? 'username' : 'email'}
        />

        <AdminPasswordField
          id="admin-login-password"
          label={TA.admin.loginPasswordLabel}
          value={password}
          onChange={(val) => {
            setPassword(val);
            if (passwordError) setPasswordError(undefined);
          }}
          placeholder={TA.admin.loginPasswordPlaceholder}
          error={passwordError}
          autoComplete={setup ? "new-password" : "current-password"}
        />

        {setup ? <TextField
          id="admin-confirm-password"
          label={TA.admin.setupConfirmLabel}
          type="password"
          required
          value={confirm}
          onChange={setConfirm}
          autoComplete="new-password"
        /> : null}
        <Button type="submit" variant="primary" fullWidth disabled={isSubmitting}>
          <Icon name="unlock" size={20} />
          <span>{isSubmitting ? TA.admin.signingIn : setup ? TA.admin.accountSetup : TA.admin.loginSubmitButton}</span>
        </Button>
      </form>
    </Card>
  );
}

export function AdminSetupForm({
  onSubmit,
}: {
  onSubmit: (passcode: string, confirmPasscode: string, hint: string) => Promise<string | null>;
}) {
  const [passcode, setPasscode] = useState('');
  const [confirm, setConfirm] = useState('');
  const [hint, setHint] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    const errMsg = await onSubmit(passcode, confirm, hint);
    setIsSubmitting(false);
    if (errMsg) {
      setError(errMsg);
    }
  };

  return (
    <Card className="section-stack">
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        <Icon name="lock" size={24} />
        <div>
          <h2 style={{ margin: 0, fontSize: 'var(--font-size-lg)' }}>{TA.admin.setupTitle}</h2>
          <p style={{ margin: '2px 0 0', fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>
            {TA.admin.setupSubtitle}
          </p>
        </div>
      </div>

      {error ? <AlertBanner tone="error">{error}</AlertBanner> : null}

      <form onSubmit={handleSubmit} className="section-stack" noValidate>
        <TextField
          id="admin-setup-pin"
          label={TA.admin.setupPinLabel}
          type="password"
          required
          value={passcode}
          onChange={setPasscode}
          placeholder={TA.admin.setupPinPlaceholder}
          autoComplete="new-password"
        />

        <TextField
          id="admin-setup-confirm"
          label={TA.admin.setupConfirmLabel}
          type="password"
          required
          value={confirm}
          onChange={setConfirm}
          placeholder={TA.admin.setupConfirmPlaceholder}
          autoComplete="new-password"
        />

        <TextField
          id="admin-setup-hint"
          label={TA.admin.setupHintLabel}
          optional
          value={hint}
          onChange={setHint}
          placeholder={TA.admin.setupHintPlaceholder}
        />

        <Button type="submit" variant="primary" fullWidth disabled={isSubmitting}>
          <Icon name="shield" size={20} />
          <span>{TA.admin.setupSubmitButton}</span>
        </Button>
      </form>
    </Card>
  );
}

export function AdminLoginForm({
  hint,
  onSubmit,
}: {
  hint?: string;
  onSubmit: (passcode: string) => Promise<{ error: string | null; lockoutSeconds?: number }>;
}) {
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [lockoutSeconds, setLockoutSeconds] = useState<number>(0);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    const result = await onSubmit(passcode);
    setIsSubmitting(false);
    if (result.error) {
      setError(result.error);
      setLockoutSeconds(result.lockoutSeconds ?? 0);
    }
  };

  return (
    <Card className="section-stack admin-auth-form">
      <AdminAuthHeading title={TA.admin.loginTitle} description={TA.admin.legacyLoginHelp} />

      {hint ? (
        <AlertBanner tone="info">
          {TA.admin.loginHintPrefix} <strong>{hint}</strong>
        </AlertBanner>
      ) : null}

      {error ? (
        <AlertBanner tone="error">
          {error}{' '}
          {lockoutSeconds > 0
            ? `(${lockoutSeconds} ${TA.admin.secondsSuffix})`
            : ''}
        </AlertBanner>
      ) : null}

      <form onSubmit={handleSubmit} className="section-stack" noValidate>
        <AdminPasswordField
          id="admin-login-pin"
          label={TA.admin.loginPinLabel}
          value={passcode}
          onChange={setPasscode}
          placeholder={TA.admin.loginPinPlaceholder}
          autoComplete="current-password"
        />

        <Button type="submit" variant="primary" fullWidth disabled={isSubmitting}>
          <Icon name="unlock" size={20} />
          <span>{TA.admin.loginSubmitButton}</span>
        </Button>
      </form>
    </Card>
  );
}

export function Stage2PlaceholderCard({
  title,
  description,
  iconName,
}: {
  title: string;
  description: string;
  iconName: 'utensils' | 'note';
}) {
  return (
    <Card className="section-stack">
      <div className="page-title-row">
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span
            style={{
              width: 42,
              height: 42,
              borderRadius: '12px',
              background: 'var(--color-primary-soft)',
              color: 'var(--color-primary)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name={iconName} size={22} />
          </span>
          <h3 style={{ margin: 0, fontSize: 'var(--font-size-lg)' }}>{title}</h3>
        </div>
        <span className="badge badge-placeholder">{TA.app.placeholderBadge}</span>
      </div>

      <p style={{ margin: 0, color: 'var(--color-text-secondary)', fontSize: 'var(--font-size-sm)' }}>
        {description}
      </p>
    </Card>
  );
}
