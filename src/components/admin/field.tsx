import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

/** Labelled input with inline error, styled for the admin. */
export function Field({
  label,
  error,
  hint,
  extra,
  ...input
}: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string[]; hint?: string; extra?: ReactNode; name: string }) {
  const id = `f-${input.name}`;
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-4">
        <label htmlFor={id} className="eyebrow block">{label}</label>
        {extra}
      </div>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-err` : hint ? `${id}-hint` : undefined}
        className="h-12 w-full border border-line bg-transparent px-4 text-[15px] outline-none transition-colors duration-500 focus:border-ink aria-[invalid]:border-red-700"
        {...input}
      />
      {hint && !error && <p id={`${id}-hint`} className="mt-2 text-xs text-ink-faint">{hint}</p>}
      {error && <p id={`${id}-err`} className="mt-2 text-xs text-red-700 dark:text-red-400">{error[0]}</p>}
    </div>
  );
}

export function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="border border-red-700/40 px-4 py-3 text-sm text-red-700 dark:text-red-400">
      {message}
    </p>
  );
}

const control =
  "w-full border border-line bg-transparent px-4 text-[15px] outline-none transition-colors duration-500 focus:border-ink aria-[invalid]:border-red-700";

function Label({ id, label, extra }: { id: string; label: string; extra?: ReactNode }) {
  return (
    <div className="mb-2 flex items-baseline justify-between gap-4">
      <label htmlFor={id} className="eyebrow block">{label}</label>
      {extra}
    </div>
  );
}

function Help({ id, error, hint }: { id: string; error?: string[]; hint?: string }) {
  if (error) return <p id={`${id}-err`} className="mt-2 text-xs text-red-700 dark:text-red-400">{error[0]}</p>;
  if (hint) return <p id={`${id}-hint`} className="mt-2 text-xs text-ink-faint">{hint}</p>;
  return null;
}

export function TextArea({
  label, error, hint, extra, ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; error?: string[]; hint?: string; extra?: ReactNode; name: string }) {
  const id = `f-${props.name}`;
  return (
    <div>
      <Label id={id} label={label} extra={extra} />
      <textarea id={id} rows={4} aria-invalid={error ? true : undefined} className={`${control} py-3 leading-relaxed`} {...props} />
      <Help id={id} error={error} hint={hint} />
    </div>
  );
}

export function Select({
  label, error, hint, children, ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string; error?: string[]; hint?: string; name: string }) {
  const id = `f-${props.name}`;
  return (
    <div>
      <Label id={id} label={label} />
      <select id={id} aria-invalid={error ? true : undefined} className={`${control} h-12`} {...props}>{children}</select>
      <Help id={id} error={error} hint={hint} />
    </div>
  );
}
