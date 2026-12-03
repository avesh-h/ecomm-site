"use client";

import { useState } from "react";

/** Shows a temporary password ONCE (it isn't stored anywhere we can show it again). */
export function PasswordNotice({ password }: { password: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="border border-ink/40 p-5">
      <p className="eyebrow">Temporary password</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <code data-testid="temp-password" className="select-all bg-paper-deep px-3 py-2 font-mono text-lg tracking-wide">{password}</code>
        <button type="button" className="btn btn-ghost min-h-11 px-4 text-[11px]"
          onClick={() => navigator.clipboard?.writeText(password).then(() => setCopied(true))}>
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <p className="mt-3 text-sm text-ink-soft">
        Send it to them privately (e.g. on WhatsApp). It’s shown <strong className="font-medium">only now</strong>. They sign in at
        <span className="whitespace-nowrap"> /admin/login</span> and must then choose their own password.
      </p>
    </div>
  );
}
