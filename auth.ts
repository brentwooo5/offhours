import NextAuth, { type NextAuthConfig } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import GitHub from 'next-auth/providers/github';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { users } from '@/db/schema';
import { findUserByEmail } from '@/db/rules';
import { DEMO_PERSONAS } from '@/db/seed';

export const demoLoginEnabled = () => process.env.DEMO_LOGIN !== '0';
export const githubEnabled = () => !!(process.env.AUTH_GITHUB_ID && process.env.AUTH_GITHUB_SECRET);

const providers: NextAuthConfig['providers'] = [
  // Portfolio demo: sign in as one of the seeded personas, no password.
  Credentials({
    id: 'demo',
    name: 'Demo persona',
    credentials: { persona: {} },
    async authorize(creds) {
      if (!demoLoginEnabled()) return null;
      const persona = DEMO_PERSONAS.find((p) => p.key === creds?.persona);
      if (!persona) return null;
      const u = await findUserByEmail(await getDb(), persona.email);
      return u ? { id: String(u.id), name: u.name, email: u.email } : null;
    },
  }),
];
if (githubEnabled()) providers.push(GitHub);

/** Create the local user row on first sign-in; keep name/avatar fresh afterwards. */
async function upsertUser(email: string, name?: string | null, image?: string | null) {
  const db = await getDb();
  const existing = await findUserByEmail(db, email);
  if (existing) {
    if (image && image !== existing.image) await db.update(users).set({ image }).where(eq(users.id, existing.id));
    return existing;
  }
  const [created] = await db.insert(users)
    .values({ email: email.toLowerCase(), name: name || email.split('@')[0], image: image ?? null })
    .onConflictDoNothing().returning();
  return created ?? (await findUserByEmail(db, email))!;
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  session: { strategy: 'jwt', maxAge: 30 * 24 * 3600 },
  pages: { signIn: '/signin' },
  providers,
  callbacks: {
    async signIn({ user }) {
      return !!user?.email; // OAuth accounts without a verified email can't be matched to a person
    },
    async jwt({ token, user }) {
      if (user?.email) {
        const local = await upsertUser(user.email, user.name, user.image);
        token.uid = local.id;
        token.name = local.name;
        token.picture = local.image ?? user.image ?? null;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && typeof token.uid === 'number') session.user.id = String(token.uid);
      return session;
    },
  },
});
