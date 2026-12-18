'use client';
import { useRef, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { importProducts, type ImportResult } from '../import-actions';

export function ImportForm() {
  const file = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [pending, start] = useTransition();

  function run(apply: boolean) {
    const f = file.current?.files?.[0];
    if (!f) return void toast.error('Choose a file first.');
    const data = new FormData();
    data.set('file', f);
    start(async () => {
      const r = await importProducts(data, apply);
      setResult(r);
      if (r.ok && r.applied) {
        toast.success(`Imported: ${r.creates} added, ${r.updates} updated.`);
        if (file.current) file.current.value = ''; // so picking the same file again re-checks it
      }
    });
  }

  const ready = result?.ok && !result.applied && result.errors.length === 0 && result.creates + result.updates > 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">3. Check and import</CardTitle>
        <CardDescription>Nothing changes until you press Import. If any row has a problem, nothing is imported.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <input ref={file} type="file" accept=".xlsx,.csv" aria-label="Product file" className="text-sm" onChange={() => setResult(null)} />
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={pending} onClick={() => run(false)}>
            {pending ? 'Checking…' : 'Check file'}
          </Button>
          {ready && (
            <Button disabled={pending} onClick={() => run(true)}>
              Import {result.creates + result.updates} products
            </Button>
          )}
        </div>
        {result && !result.ok && (
          <p role="alert" className="text-sm font-medium text-red-600">
            {result.error}
          </p>
        )}
        {result?.ok && (
          <div className="grid gap-2 text-sm" data-testid="import-result">
            <p>
              {result.applied ? 'Imported.' : 'Checked.'} New: <b>{result.creates}</b> · Updates: <b>{result.updates}</b> · Problems: <b>{result.errors.length}</b>
            </p>
            {result.ignoredColumns.length > 0 && <p className="text-amber-700">Ignored columns: {result.ignoredColumns.join(', ')}</p>}
            {result.errors.length > 0 && (
              <ul className="grid max-h-72 gap-1 overflow-y-auto rounded border bg-red-50 p-3 text-red-800">
                {result.errors.map((e) => (
                  <li key={e.line}>
                    Row {e.line}: {e.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
