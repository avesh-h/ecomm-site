"use client";

import { useState, type InputHTMLAttributes } from "react";

function EyeIcon({ open }: { open: boolean }) {
  return (
    <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="3" />
      {!open && <path d="m4 20 16-16" />}
    </svg>
  );
}

/**
 * Password input with a show/hide (eye) button, styled like <Field>. The value is never
 * shown unless the person taps the eye; it hides again on the next tap.
 */
export function PasswordField({
  label,
  error,
  hint,
  ...input
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { label: string; error?: string[]; hint?: string; name: string }) {
  const [visible, setVisible] = useState(false);
  const id = `f-${input.name}`;
  return (
    <div>
      <label htmlFor={id} className="eyebrow mb-2 block">{label}</label>
      <div className="relative">
        <input
          id={id}
          type={visible ? "text" : "password"}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-err` : hint ? `${id}-hint` : undefined}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className="h-12 w-full border border-line bg-transparent pl-4 pr-12 text-[15px] outline-none transition-colors duration-500 focus:border-ink aria-[invalid]:border-red-700"
          {...input}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          aria-controls={id}
          className="absolute inset-y-0 right-0 inline-flex w-12 cursor-pointer items-center justify-center text-ink-faint transition-colors duration-500 hover:text-ink focus-visible:text-ink focus-visible:outline-offset-[-4px]"
        >
          <EyeIcon open={visible} />
        </button>
      </div>
      {hint && !error && <p id={`${id}-hint`} className="mt-2 text-xs text-ink-faint">{hint}</p>}
      {error && <p id={`${id}-err`} className="mt-2 text-xs text-red-700 dark:text-red-400">{error[0]}</p>}
    </div>
  );
}
