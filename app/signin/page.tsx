import { auth, demoLoginEnabled, githubEnabled } from '@/auth';
import { isPublicDemo } from '@/lib/demo';
import { DEMO_PERSONAS } from '@/db/seed';
import SigninClient from './SigninClient';

export const dynamic = 'force-dynamic';

export default async function SigninPage({ searchParams }: { searchParams: Promise<{ callbackUrl?: string; error?: string }> }) {
  const { callbackUrl, error } = await searchParams;
  const session = await auth();
  // Only same-site relative paths: never bounce somewhere external after sign-in.
  const next = callbackUrl && callbackUrl.startsWith('/') && !callbackUrl.startsWith('//') ? callbackUrl : '/';
  return (
    <SigninClient
      next={next}
      error={!!error}
      currentName={session?.user?.name ?? null}
      currentNameEn={DEMO_PERSONAS.find((p) => p.email === session?.user?.email)?.name_en ?? null}
      personas={demoLoginEnabled() ? DEMO_PERSONAS.map(({ key, name, name_en }) => ({ key, name, name_en })) : []}
      github={githubEnabled()}
      publicDemo={isPublicDemo()}
    />
  );
}
