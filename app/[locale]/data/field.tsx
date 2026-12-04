import type { ReactNode } from "react";

type FieldProps = {
  id: string;
  label: string;
  error?: string;
  description?: string;
  icon?: ReactNode;
};

function describedBy({ id, error, description }: FieldProps) {
  return (
    [error && `${id}-error`, description && `${id}-description`]
      .filter(Boolean)
      .join(" ") || undefined
  );
}

function Field({
  id,
  label,
  error,
  description,
  icon,
  children,
}: FieldProps & { children: ReactNode }) {
  return (
    <div className="data-field">
      <label htmlFor={id}>
        {icon}
        {label}
      </label>
      {children}
      {description && <p id={`${id}-description`}>{description}</p>}
      {error && (
        <p id={`${id}-error`} className="data-field-error">
          {error}
        </p>
      )}
    </div>
  );
}

export function TextField({
  value,
  onChange,
  placeholder,
  numeric,
  ltr,
  ...props
}: FieldProps & {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  numeric?: boolean;
  ltr?: boolean;
}) {
  return (
    <Field {...props}>
      <input
        id={props.id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        inputMode={numeric ? "decimal" : undefined}
        dir={numeric || ltr ? "ltr" : undefined}
        autoComplete="off"
        aria-invalid={Boolean(props.error)}
        aria-describedby={describedBy(props)}
      />
    </Field>
  );
}

export function SelectField<Value extends string>({
  value,
  onChange,
  options,
  ...props
}: FieldProps & {
  value: Value;
  onChange: (value: Value) => void;
  options: readonly { value: Value; label: string }[];
}) {
  return (
    <Field {...props}>
      <select
        id={props.id}
        value={value}
        onChange={(event) => onChange(event.target.value as Value)}
        aria-invalid={Boolean(props.error)}
        aria-describedby={describedBy(props)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </Field>
  );
}
