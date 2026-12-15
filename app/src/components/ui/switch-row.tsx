'use client';

/**
 * On/off row (Gantabya's Switch): label and optional hint on the left, a switch on the right.
 * A real checkbox underneath, so keyboard, forms and screen readers behave natively.
 */
export function SwitchRow({ checked, onChange, label, hint, disabled = false }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  return (
    <label
      className={`flex items-start justify-between gap-4 rounded-xl border border-border bg-card px-3.5 py-2.5 transition ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer hover:border-border-strong'}`}
    >
      <span className="min-w-0">
        <span className="block text-sm font-medium text-foreground">{label}</span>
        {hint && <span className="mt-0.5 block text-xs text-muted-foreground">{hint}</span>}
      </span>
      <span className="relative mt-0.5 inline-flex shrink-0">
        <input type="checkbox" role="switch" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
        <span className="h-5 w-9 rounded-full bg-border-strong transition peer-checked:bg-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary" />
        <span className="pointer-events-none absolute top-0.5 left-0.5 size-4 rounded-full bg-white transition peer-checked:translate-x-4" />
      </span>
    </label>
  );
}
