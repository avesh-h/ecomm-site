"use client";

import type { ButtonHTMLAttributes } from "react";
import { useFormStatus } from "react-dom";

/**
 * A submit button for plain `<form action={serverAction}>` forms: while the form is sending it
 * is disabled (no double-clicks) and can show `pendingText`. Several buttons in one form (e.g.
 * status buttons) all lock together; only the one that was pressed shows the pending text.
 */
export function SubmitButton({
  children, pendingText, className = "", ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { pendingText?: string }) {
  const { pending, data } = useFormStatus();
  const mine = pending && (props.name === undefined || data?.get(props.name) === props.value);
  return (
    <button type="submit" {...props} disabled={pending || props.disabled} aria-busy={mine || undefined}
      className={`${className} disabled:cursor-wait aria-busy:opacity-60`}>
      {mine && pendingText ? pendingText : children}
    </button>
  );
}
