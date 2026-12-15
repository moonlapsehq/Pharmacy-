import type { Metadata } from 'next';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Sign in' };

const NOTES: Record<string, string> = {
  invited: 'Your password is set. Sign in, then set up your authenticator app.',
  expired: 'You were signed out after 12 hours. Please sign in again.',
};

export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  const { note } = await searchParams;
  return <LoginForm note={typeof note === 'string' ? NOTES[note] : undefined} />;
}
