import NextAuth, { type NextAuthConfig } from "next-auth";
import Google from "next-auth/providers/google";
import Credentials from "next-auth/providers/credentials";
import type { Provider } from "next-auth/providers";

export const GOOGLE_SCOPES = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/gmail.send",
  "https://www.googleapis.com/auth/gmail.readonly",
];

export const googleEnabled = Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);
export const devLoginEnabled = process.env.NODE_ENV === "development";

const providers: Provider[] = [];

if (googleEnabled) {
  providers.push(
    Google({
      clientId: process.env.AUTH_GOOGLE_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET,
      authorization: {
        params: { scope: GOOGLE_SCOPES.join(" "), access_type: "offline", prompt: "consent" },
      },
    }),
  );
}

if (devLoginEnabled) {
  providers.push(
    Credentials({
      id: "dev-email",
      name: "Continue with email (dev)",
      credentials: { email: { label: "Email", type: "email" } },
      authorize(credentials) {
        const email = String(credentials?.email ?? "").trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
        return { id: email, email, name: null };
      },
    }),
  );
}

type BackendSession = {
  token: string;
  user: { id: string; email: string; name: string | null };
  workspaces: { id: string; name: string; slug: string; onboarded_at: string | null; role: string }[];
};

async function exchange(body: Record<string, unknown>): Promise<BackendSession> {
  const res = await fetch(`${process.env.API_URL}/v1/auth/session`, {
    method: "POST",
    headers: { "content-type": "application/json", "X-Internal-Secret": process.env.WG_INTERNAL_SECRET ?? "" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Warmgraph sign-in exchange failed (${res.status})`);
  return res.json();
}

const config: NextAuthConfig = {
  providers,
  pages: { signIn: "/login" },
  // The backend token lives 14 days; keep the cookie in step with it.
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 14 },
  trustHost: true,
  callbacks: {
    async jwt({ token, user, account, profile }) {
      if (account && user?.email) {
        const scopes = (account.scope ?? "").split(/\s+/).filter(Boolean);
        const data = await exchange({
          email: user.email,
          name: user.name ?? (profile?.name as string | undefined) ?? null,
          avatar_url: user.image ?? (profile?.picture as string | undefined) ?? null,
          google_access_token: account.provider === "google" ? account.access_token ?? null : null,
          google_refresh_token: account.provider === "google" ? account.refresh_token ?? null : null,
          google_scopes: account.provider === "google" ? scopes : [],
        });
        // Kept in the encrypted JWT cookie only. The session callback below never copies it out.
        token.wg = data.token;
        token.uid = data.user.id;
        token.provider = account.provider;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = String(token.uid ?? "");
      }
      (session as unknown as { provider?: string }).provider = token.provider as string | undefined;
      return session;
    },
  },
};

export const { handlers, auth, signIn, signOut } = NextAuth(config);
