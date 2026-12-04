import type { DefaultSession } from "next-auth"

declare module "next-auth" {
    /**
     * Returned by `useSession`, `getSession` and received as a prop on the `SessionProvider` React Context
     */
    interface User {
        /** true für Sandbox-Demo-Nutzer */
        isDemo?: boolean
    }

    interface Session {
        user: {
            /** Datenbank-ID des Nutzers */
            id: string
            /** true für Sandbox-Demo-Nutzer */
            isDemo?: boolean
        } & DefaultSession["user"]
    }
}
