import { Badge } from '@/components/ui/badge';
import type { LiveState } from '../workflow';

export const LIVE_LABEL: Record<LiveState, string> = { draft: 'Draft', review: 'Waiting for review', scheduled: 'Scheduled', live: 'Published', trash: 'In trash' };
const VARIANT = { draft: 'secondary', review: 'due', scheduled: 'outline', live: 'in', trash: 'secondary' } as const;

export function PostStatus({ state }: { state: LiveState }) {
  return <Badge variant={VARIANT[state]}>{LIVE_LABEL[state]}</Badge>;
}
