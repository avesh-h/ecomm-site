"use client";

import type { FitMode } from "@/lib/images/resize";

const OPTIONS: { value: FitMode; short: string; label: string; hint: string }[] = [
  { value: "fill", short: "Fill", label: "Fill frame", hint: "Fill frame: crops to fill the 4:5 frame (best for clothes, people)" },
  { value: "fit", short: "Whole", label: "Whole product", hint: "Whole product: shows everything on a soft background (best for wide items)" },
];

/** Two-way switch: crop the photo to fill the 4:5 frame, or fit the whole product inside it. */
export function FitToggle({
  value,
  onChange,
  disabled,
  className = "",
}: {
  value: FitMode;
  onChange: (mode: FitMode) => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label="Photo framing" className={`inline-flex border border-line ${className}`}>
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          aria-label={o.label}
          title={o.hint}
          disabled={disabled}
          onClick={() => value !== o.value && onChange(o.value)}
          className={`min-h-9 cursor-pointer whitespace-nowrap px-3 text-[11px] transition-colors duration-500 disabled:opacity-50 ${
            value === o.value ? "bg-ink text-paper" : "text-ink-soft hover:text-ink"
          }`}
        >
          {o.short}
        </button>
      ))}
    </div>
  );
}
