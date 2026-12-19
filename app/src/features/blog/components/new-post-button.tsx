'use client';
import { Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { useAction } from '@/hooks/use-action';
import { createPost } from '../actions';

export function NewPostButton() {
  const { pending, run } = useAction();
  const router = useRouter();
  return (
    <Button disabled={pending} onClick={() => run(() => createPost(), { refresh: false, onSuccess: (r) => router.push(`/blog/${r.id}`) })}>
      <Plus /> {pending ? 'Creating…' : 'New post'}
    </Button>
  );
}
