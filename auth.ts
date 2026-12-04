import NextAuth from "next-auth"
import { PrismaAdapter } from "@auth/prisma-adapter"
import prisma from "./app/lib/prisma"
import authConfig from "./auth.config"
import Credentials from "next-auth/providers/credentials"
import { isDemoLoginEnabled } from "./app/lib/security-flags"

export const { auth, handlers, signIn, signOut } = NextAuth({
    adapter: PrismaAdapter(prisma),
    session: { strategy: "jwt" },
    pages: authConfig.pages,
    callbacks: authConfig.callbacks,
    providers: [
        ...authConfig.providers.filter((p) => typeof p === "function" || p.id !== "credentials"),
        Credentials({
            name: "Demo Login",
            credentials: {
                id: { label: "ID", type: "text" }
            },
            async authorize(credentials) {
                if (!isDemoLoginEnabled() || !credentials?.id) return null;

                const user = await prisma.user.findUnique({
                    where: { id: credentials.id as string }
                });

                if (user && user.isDemo) {
                    return {
                        id: user.id,
                        name: user.name || "Demo User",
                        email: user.email,
                        image: user.image,
                        isDemo: true,
                    };
                }
                return null;
            }
        })
    ]
})
