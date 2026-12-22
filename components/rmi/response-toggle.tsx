"use client";

import { RESPONSE_LABEL, RESPONSE_ORDER, type Response } from "@/lib/rmi/answers";

/**
 * Yes, Partial, No or N/A, built on real radio inputs so arrow keys, screen
 * readers and form semantics come for free, like the yes/no control it
 * replaces. Pass `allow` to offer fewer choices.
 */
export function ResponseToggle({
  name,
  legend,
  value,
  onChange,
  size = "md",
  tone = "default",
  allow = RESPONSE_ORDER,
  disabled = false,
}: {
  name: string;
  legend: string;
  value: Response | null;
  onChange: (value: Response) => void;
  size?: "md" | "sm";
  tone?: "default" | "muted";
  allow?: Response[];
  disabled?: boolean;
}) {
  const big = size === "md";
  return (
    <fieldset className="flex shrink-0 flex-wrap gap-1.5 sm:gap-2" disabled={disabled}>
      <legend className="sr-only">{legend}</legend>
      {allow.map((r) => {
        const selected = value === r;
        const id = `${name}-${r}`;
        return (
          <div key={r} className="relative">
            <input
              type="radio"
              id={id}
              name={name}
              checked={selected}
              onChange={() => onChange(r)}
              className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
            />
            <label
              htmlFor={id}
              className={`flex cursor-pointer items-center justify-center rounded-full border text-center font-medium transition-colors duration-150 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-forest-700 peer-disabled:cursor-not-allowed peer-disabled:opacity-50 ${
                big ? "h-11 min-w-[3.75rem] px-3 text-[0.9375rem]" : "h-9 min-w-[3.25rem] px-2.5 text-[0.8125rem]"
              } ${
                selected
                  ? r === "partial"
                    ? "border-forest-700 bg-forest-700 text-bone-50"
                    : "border-forest-900 bg-forest-900 text-bone-50"
                  : tone === "muted"
                    ? "border-forest-900/15 bg-bone-100 text-forest-900/70 hover:border-forest-900/40"
                    : "border-forest-900/15 bg-bone-50 text-forest-900/70 hover:border-forest-900/40 hover:text-forest-900"
              }`}
            >
              {RESPONSE_LABEL[r]}
            </label>
          </div>
        );
      })}
    </fieldset>
  );
}
