import Link from 'next/link';

export const metadata = { title: 'Seite nicht gefunden' };

export default function NotFound() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-[#09090b] px-6">
      <div className="max-w-md w-full rounded-2xl border border-zinc-800 bg-zinc-900 p-8 text-center">
        <p className="text-sm text-zinc-500">Fehler 404</p>
        <h1 className="mt-1 text-xl font-semibold text-zinc-100">Seite nicht gefunden</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Die gesuchte Seite existiert nicht oder wurde verschoben.
        </p>
        <Link
          href="/dashboard"
          className="mt-6 inline-block rounded-lg bg-zinc-100 px-4 py-2 text-sm font-medium text-zinc-900 hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
        >
          Zum Dashboard
        </Link>
      </div>
    </main>
  );
}
