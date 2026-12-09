import type { ReactNode } from 'react';
import { TA } from '../../i18n/ta';
import { Icon, type IconName } from './Icon';

export type FieldAccentTone = 'teal' | 'coral' | 'indigo' | 'gold';

interface BaseFieldProps {
  id: string;
  label: string;
  icon?: IconName;
  accentTone?: FieldAccentTone;
  required?: boolean;
  optional?: boolean;
  isValidFilled?: boolean;
  hint?: string;
  error?: string;
}

interface TextFieldProps extends BaseFieldProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
  type?: 'text' | 'tel' | 'date' | 'password' | 'number' | 'email';
  autoComplete?: string;
  inputMode?: 'text' | 'tel' | 'numeric';
  inputAction?: ReactNode;
}

function FieldLabelRow({
  id,
  label,
  icon,
  required,
  optional,
  isValidFilled,
}: Pick<
  BaseFieldProps,
  'id' | 'label' | 'icon' | 'required' | 'optional' | 'isValidFilled'
>) {
  return (
    <div className="field-label-row">
      <label className="field-label" htmlFor={id}>
        {icon ? (
          <span className="field-icon-pill" aria-hidden="true">
            <Icon name={icon} size={15} />
          </span>
        ) : null}
        <span>{label}</span>
        {required ? (
          <span className="field-required" aria-hidden="true">
            {TA.app.requiredMark}
          </span>
        ) : null}
        {optional ? <span className="field-optional">{TA.app.optionalLabel}</span> : null}
      </label>

      {isValidFilled ? (
        <span className="field-status-pill field-status-done" aria-hidden="true">
          <Icon name="check" size={12} />
        </span>
      ) : null}
    </div>
  );
}

export function TextField({
  id,
  label,
  icon,
  accentTone,
  required,
  optional,
  isValidFilled,
  hint,
  error,
  value,
  onChange,
  placeholder,
  maxLength,
  type = 'text',
  autoComplete,
  inputMode,
  inputAction,
}: TextFieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;

  const input = (
    <input
      id={id}
      type={type}
      className={`field-input ${
        error ? 'field-input-error' : value.trim() ? 'field-input-filled' : ''
      }`}
      data-tone={accentTone}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      maxLength={maxLength}
      required={required}
      autoComplete={autoComplete}
      inputMode={inputMode}
      aria-invalid={Boolean(error)}
      aria-describedby={describedBy}
    />
  );

  return (
    <div className="field-group">
      <FieldLabelRow
        id={id}
        label={label}
        icon={icon}
        required={required}
        optional={optional}
        isValidFilled={isValidFilled}
      />
      {inputAction ? <div className="field-input-with-action">{input}{inputAction}</div> : input}
      {error ? (
        <p id={errorId} className="field-error" role="alert">
          <Icon name="alert" size={16} />
          <span>{error}</span>
        </p>
      ) : null}
      {hint ? (
        <p id={hintId} className="field-hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

interface SuggestionFieldProps extends TextFieldProps {
  suggestions: string[];
  mode?: 'replace' | 'prefix';
}

export function SuggestionField({
  suggestions,
  mode = 'replace',
  onChange,
  value,
  ...rest
}: SuggestionFieldProps) {
  const handleSelectSuggestion = (suggestion: string) => {
    if (mode === 'prefix') {
      const trimmed = value.trim();
      if (!trimmed) {
        onChange(suggestion);
        return;
      }
      const alreadyHasPrefix = suggestions.some((s) => trimmed.startsWith(s.trim()));
      if (alreadyHasPrefix) {
        const cleaned = suggestions.reduce(
          (acc, s) =>
            acc.startsWith(s.trim())
              ? acc.slice(s.trim().length).replace(/^[\s-]+/, '')
              : acc,
          trimmed
        );
        onChange(`${suggestion}${cleaned}`);
      } else {
        onChange(`${suggestion}${trimmed}`);
      }
      return;
    }
    onChange(suggestion);
  };

  return (
    <div className="section-stack field-with-suggestions" style={{ gap: '10px' }}>
      <TextField {...rest} value={value} onChange={onChange} />
      <div className="chip-row chip-row-scroll" role="group" aria-label={`${rest.label} பரிந்துரைகள்`}>
        {suggestions.map((suggestion) => {
          const cleanLabel = suggestion.replace(/\s*-\s*$/, '');
          const isMatched =
            mode === 'replace'
              ? value.trim() === suggestion.trim()
              : value.trim().startsWith(suggestion.trim());
          return (
            <button
              key={suggestion}
              type="button"
              className={`suggestion-chip ${isMatched ? 'suggestion-chip-active' : ''}`}
              onClick={() => handleSelectSuggestion(suggestion)}
            >
              {isMatched ? <Icon name="check" size={14} /> : null}
              <span>{cleanLabel}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface TextAreaFieldProps extends BaseFieldProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
}

export function TextAreaField({
  id,
  label,
  icon,
  accentTone,
  required,
  optional,
  isValidFilled,
  hint,
  error,
  value,
  onChange,
  placeholder,
  maxLength,
}: TextAreaFieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;

  return (
    <div className="field-group">
      <FieldLabelRow
        id={id}
        label={label}
        icon={icon}
        required={required}
        optional={optional}
        isValidFilled={isValidFilled}
      />
      <textarea
        id={id}
        className={`field-textarea ${
          error ? 'field-input-error' : value.trim() ? 'field-input-filled' : ''
        }`}
        data-tone={accentTone}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
      />
      {error ? (
        <p id={errorId} className="field-error" role="alert">
          <Icon name="alert" size={16} />
          <span>{error}</span>
        </p>
      ) : null}
      {hint ? (
        <p id={hintId} className="field-hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
