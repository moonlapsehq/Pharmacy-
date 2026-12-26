'use client';
import { useState } from 'react';
import { SwitchRow } from '@/components/ui/switch-row';
import { useAction } from '@/hooks/use-action';
import { setLuckyDrawEnabled } from '../actions';

export function LuckyDrawSwitch({ enabled }: { enabled: boolean }) {
  const [on, setOn] = useState(enabled);
  const { pending, run } = useAction();
  return (
    <SwitchRow
      label="Members can spin"
      hint="Off pauses the game at once. Rewards already won can still be used. The website's Lucky Draw links show or hide at the next Publish changes."
      checked={on}
      disabled={pending}
      onChange={(v) => {
        setOn(v);
        run(() => setLuckyDrawEnabled(v), {
          success: v ? 'Lucky Draw is on. Publish changes to show its links on the website.' : 'Lucky Draw is paused.',
          onError: () => setOn(!v),
        });
      }}
    />
  );
}
