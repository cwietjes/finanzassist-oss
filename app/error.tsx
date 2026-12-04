'use client';

import Link from 'next/link';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="min-h-screen flex items-center justify-center bg-[#09090b] px-6">
      <div role="alert" className="max-w-md w-full rounded-2xl border border-zinc-800 bg-zinc-900 p-8 text-center">
        <h1 className="text-xl font-semibold text-zinc-100">Etwas ist schiefgelaufen</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Die Seite konnte nicht geladen werden. Bitte versuchen Sie es erneut.
        </p>
        <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
          <button
            type="button"
            onClick={reset}
            className="rounded-lg bg-zinc-100 px-4 py-2 text-sm font-medium text-zinc-900 hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
          >
            Erneut versuchen
          </button>
          <Link
            href="/dashboard"
            className="rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-200 hover:bg-zinc-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
          >
            Zum Dashboard
          </Link>
        </div>
        {error.digest && <p className="mt-6 text-xs text-zinc-400">Fehler-ID: {error.digest}</p>}
      </div>
    </main>
  );
}
