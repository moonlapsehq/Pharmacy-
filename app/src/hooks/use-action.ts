'use client';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { toast } from 'sonner';
import type { ActionResult } from '@/lib/action';

type Ok<R> = Extract<R, { ok: true }>;
type Options<R> = {
  /** Toast shown on success; a function gets the result. */
  success?: string | ((r: Ok<R>) => string);
  onSuccess?: (r: Ok<R>) => void;
  /** Shows the error somewhere other than a toast (e.g. under the form). */
  onError?: (message: string) => void;
  /** Re-fetch the page's server data afterwards (default true). */
  refresh?: boolean;
};

/** Runs a server action with a pending state, error/success toasts and a refresh: one pattern for every button and form. */
export function useAction() {
  const [pending, start] = useTransition();
  const router = useRouter();

  function run<R extends ActionResult>(action: () => Promise<R>, opts: Options<R> = {}) {
    start(async () => {
      let r: R;
      try {
        r = await action();
      } catch {
        const msg = 'Something went wrong. Check your connection and try again.';
        return void (opts.onError ? opts.onError(msg) : toast.error(msg));
      }
      if (!r.ok) return void (opts.onError ? opts.onError(r.error) : toast.error(r.error));
      const ok = r as Ok<R>;
      const msg = typeof opts.success === 'function' ? opts.success(ok) : opts.success;
      if (msg) toast.success(msg);
      opts.onSuccess?.(ok);
      if (opts.refresh !== false) router.refresh();
    });
  }

  return { pending, run };
}
