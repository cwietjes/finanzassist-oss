'use client';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="de">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#09090b',
          color: '#f4f4f5',
          fontFamily: 'system-ui, -apple-system, Segoe UI, Arial, sans-serif',
        }}
      >
        <div
          role="alert"
          style={{
            maxWidth: 420,
            margin: 24,
            padding: 32,
            textAlign: 'center',
            background: '#18181b',
            border: '1px solid #27272a',
            borderRadius: 16,
          }}
        >
          <h1 style={{ fontSize: 20, fontWeight: 600, margin: 0 }}>Etwas ist schiefgelaufen</h1>
          <p style={{ fontSize: 14, color: '#a1a1aa', marginTop: 8 }}>
            Die Anwendung konnte nicht geladen werden. Bitte versuchen Sie es erneut.
          </p>
          <div style={{ marginTop: 24, display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={reset}
              style={{
                padding: '8px 16px',
                fontSize: 14,
                fontWeight: 500,
                borderRadius: 8,
                border: 'none',
                background: '#f4f4f5',
                color: '#18181b',
                cursor: 'pointer',
              }}
            >
              Erneut versuchen
            </button>
            {/* Bewusst <a>: Nach einem Root-Fehler ist ein vollständiger Seitenneuladen sicherer als Client-Navigation. */}
            <a
              href="/dashboard"
              style={{
                padding: '8px 16px',
                fontSize: 14,
                fontWeight: 500,
                borderRadius: 8,
                border: '1px solid #3f3f46',
                color: '#e4e4e7',
                textDecoration: 'none',
              }}
            >
              Zum Dashboard
            </a>
          </div>
          {error.digest && <p style={{ marginTop: 24, fontSize: 12, color: '#52525b' }}>Fehler-ID: {error.digest}</p>}
        </div>
      </body>
    </html>
  );
}
