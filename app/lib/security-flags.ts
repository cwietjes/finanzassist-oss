/**
 * Zentrale Sicherheits-Schalter (per Umgebungsvariable).
 */

/** Demo-Login ist nur aktiv, wenn DEMO_LOGIN_ENABLED=true gesetzt ist. */
export function isDemoLoginEnabled(): boolean {
    return process.env.DEMO_LOGIN_ENABLED === 'true';
}
