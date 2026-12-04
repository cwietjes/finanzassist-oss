'use client';

import { signIn } from 'next-auth/react';

export default function SignIn() {
    return (
        <div className="min-h-screen flex items-center justify-center bg-[#09090b]">
            <div className="w-full max-w-md p-8">
                <div className="mb-8 text-center">
                    <h1 className="text-2xl font-bold text-white mb-2 tracking-tight">Anmelden</h1>
                    <p className="text-zinc-400 text-sm">Melde dich an, um FinanzAssist zu nutzen.</p>
                </div>

                <div className="bg-zinc-900 border border-white/10 rounded-2xl p-8 space-y-5">
                    <button
                        type="button"
                        onClick={() => signIn('google', { callbackUrl: '/dashboard' })}
                        className="w-full bg-white text-zinc-900 font-semibold py-3 rounded-xl hover:bg-zinc-200 transition-colors flex items-center justify-center gap-3 text-base"
                    >
                        <svg className="w-5 h-5" aria-hidden="true" focusable="false" role="img" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 488 512">
                            <path fill="currentColor" d="M488 261.8C488 403.3 391.1 504 248 504 110.8 504 0 393.2 0 256S110.8 8 248 8c66.8 0 123 24.5 166.3 64.9l-67.5 64.9C258.5 52.6 94.3 116.6 94.3 256c0 86.5 69.1 156.6 153.7 156.6 98.2 0 135-70.4 140.8-106.9H248v-85.3h236.1c2.3 12.7 3.9 24.9 3.9 41.4z"></path>
                        </svg>
                        Mit Google anmelden
                    </button>
                </div>
            </div>
        </div>
    );
}
