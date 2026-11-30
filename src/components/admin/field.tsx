import type { InputHTMLAttributes } from "react";

/** Labelled input with inline error, styled for the admin. */
export function Field({
  label,
  error,
  hint,
  ...input
}: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string[]; hint?: string; name: string }) {
  const id = `f-${input.name}`;
  return (
    <div>
      <label htmlFor={id} className="eyebrow mb-2 block">{label}</label>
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
