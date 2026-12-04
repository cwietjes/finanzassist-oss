import Google from "next-auth/providers/google"
import Credentials from "next-auth/providers/credentials"
import type { NextAuthConfig } from "next-auth"

const authConfig = {
    providers: [
        Google({
            clientId: process.env.GOOGLE_CLIENT_ID!,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
            authorization: {
                params: {
                    prompt: "consent",
                    access_type: "offline",
                    response_type: "code"
                }
            }
        }),
        Credentials({
            name: "Demo Login",
            credentials: {
                id: { label: "ID", type: "text" }
            },
            async authorize(credentials) {
                // Edge fallback; actual authorization is handled in auth.ts with Prisma verification
                if (credentials?.id && typeof credentials.id === "string") {
                    return {
                        id: credentials.id,
                        name: "Demo User",
                        email: `demo-${credentials.id}@example.com`,
                        isDemo: true
                    };
                }
                return null;
            }
        })
    ],
    pages: {
        signIn: "/",
    },
    callbacks: {
        async signIn({ user, account }) {
            // Optional: nur bestimmte Google-Konten zulassen (ALLOWED_EMAILS=a@x.de,b@y.de)
            const allowed = (process.env.ALLOWED_EMAILS || '')
                .split(',')
                .map((e) => e.trim().toLowerCase())
                .filter(Boolean);
            if (account?.provider === 'google' && allowed.length > 0) {
                return allowed.includes(String(user?.email || '').toLowerCase());
            }
            return true;
        },
        async jwt({ token, user }) {
            if (user) {
                token.id = user.id;
                token.isDemo = Boolean(user.isDemo);
            }
            // Bewusst KEINE Übernahme von Client-Daten bei trigger === "update":
            // Vorher wurde `session` aus dem Browser ungeprüft ins Token gemischt –
            // damit hätte man id/isDemo auf andere Werte setzen können (S7).
            return token;
        },
        async session({ session, token }) {
            if (token && session.user) {
                session.user.id = token.id as string;
                session.user.isDemo = Boolean(token.isDemo);
            }
            return session;
        },
        async redirect({ url, baseUrl }) {
            if (url.startsWith("/")) return `${baseUrl}${url}`;
            if (new URL(url).origin === baseUrl) return url;
            return `${baseUrl}/dashboard`;
        }
    }
} satisfies NextAuthConfig

export default authConfig
