'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAction } from '@/hooks/use-action';
import { setCategoryDiscount } from '../actions';
import { DiscountChoice, type DiscountMode } from './discount-choice';

/** A category's member discount: the standard rate, or its own % for every product in it (products can still set theirs). */
export function CategoryDiscountCard({ categoryId, pct, standardPct }: { categoryId: string; pct: string | null; standardPct: number }) {
  const [mode, setMode] = useState<DiscountMode>(pct === null ? 'standard' : 'custom');
  const [value, setValue] = useState(pct === null ? '' : String(Number(pct)));
  const [error, setError] = useState<string | null>(null);
  const { pending, run } = useAction();

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Member discount</CardTitle>
        <CardDescription>For every product in this category, unless a product sets its own.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            if (mode === 'custom' && value.trim() === '') return setError('Enter the member discount %, or choose Standard.');
            run(() => setCategoryDiscount(categoryId, mode === 'custom' ? value : null), { success: 'Member discount saved.', onError: setError });
          }}
        >
          <DiscountChoice
            name="category-discount"
            mode={mode}
            pct={value}
            inherited={`${standardPct}% off, the standard rate`}
            onChange={(m, p) => {
              setMode(m);
              setValue(p);
            }}
          />
          {error && (
            <p role="alert" className="text-sm font-medium text-red-600">
              {error}
            </p>
          )}
          <Button type="submit" className="justify-self-start" disabled={pending}>
            {pending ? 'Saving…' : 'Save discount'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
