'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export type PromptField = { name: string; label: string; defaultValue?: string; required?: boolean; maxLength?: number; hint?: string; type?: 'text' | 'url' | 'checkbox' };
export type PromptValues = Record<string, string | boolean>;

/** A small form in a dialog (link address, video address, photo description). onSubmit returns an error to show, or null. */
export function PromptDialog({
  open,
  onOpenChange,
  title,
  description,
  fields,
  submitLabel,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  fields: PromptField[];
  submitLabel: string;
  onSubmit: (values: PromptValues) => string | null;
}) {
  const [error, setError] = useState<string | null>(null);
  return (
    <Dialog open={open} onOpenChange={(o) => (setError(null), onOpenChange(o))}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            e.stopPropagation(); // a dialog opened inside another form (the product form) must not submit it too
            const f = new FormData(e.currentTarget);
            const values: PromptValues = Object.fromEntries(fields.map((x) => [x.name, x.type === 'checkbox' ? f.get(x.name) === 'on' : String(f.get(x.name) ?? '').trim()]));
            const err = onSubmit(values);
            if (err) setError(err);
            else onOpenChange(false);
          }}
        >
          {fields.map((x) =>
            x.type === 'checkbox' ? (
              <label key={x.name} className="flex items-center gap-2 text-sm">
                <input type="checkbox" name={x.name} defaultChecked={x.defaultValue === 'true'} className="size-4 accent-primary" />
                {x.label}
              </label>
            ) : (
              <div key={x.name} className="grid gap-2">
                <Label htmlFor={`prompt-${x.name}`}>{x.label}</Label>
                <Input id={`prompt-${x.name}`} name={x.name} type={x.type === 'url' ? 'url' : 'text'} defaultValue={x.defaultValue} required={x.required} maxLength={x.maxLength} autoComplete="off" />
                {x.hint && <p className="text-xs text-muted-foreground">{x.hint}</p>}
              </div>
            )
          )}
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="submit">{submitLabel}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
