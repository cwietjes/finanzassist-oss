import NextAuth from "next-auth"
import authConfig from "./auth.config"

const { auth } = NextAuth(authConfig)

export default auth((req) => {
    // Nur eine echte Sitzung mit Nutzer-ID zählt – nicht bloß ein vorhandenes
    // auth-Objekt (Auth.js lieferte bei Konfigurationsfehlern ein Fehlerobjekt, GHSA-8fpg-xm3f-6cx3)
    const isLoggedIn = Boolean(req.auth?.user?.id);
    const { nextUrl } = req;
    const isOnDashboard = nextUrl.pathname.startsWith('/dashboard');
    const isLandingPage = nextUrl.pathname === '/' || nextUrl.pathname === '/auth/signin';

    // Belegfotos und -PDFs nur für angemeldete Nutzer
    if (nextUrl.pathname.startsWith('/uploads/') && !isLoggedIn) {
        return new Response('Unauthorized', { status: 401 });
    }

    if (isLandingPage && isLoggedIn) {
        return Response.redirect(new URL('/dashboard', nextUrl));
    }

    if (isOnDashboard && !isLoggedIn) {
        return Response.redirect(new URL('/', nextUrl));
    }
})

export const config = {
    matcher: [
        "/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
        "/uploads/:path*",
    ],
}
