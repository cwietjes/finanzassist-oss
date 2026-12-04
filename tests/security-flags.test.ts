import { afterEach, describe, expect, it, vi } from 'vitest';
import { isDemoLoginEnabled } from '@/app/lib/security-flags';
import authConfig from '@/auth.config';

afterEach(() => vi.unstubAllEnvs());

describe('Demo-Login-Schalter (S1)', () => {
    it('ist ohne Variable aus', () => {
        vi.stubEnv('DEMO_LOGIN_ENABLED', '');
        expect(isDemoLoginEnabled()).toBe(false);
    });
    it.each(['1', 'yes', 'TRUE', 'false'])('bleibt bei %j aus', (value) => {
        vi.stubEnv('DEMO_LOGIN_ENABLED', value);
        expect(isDemoLoginEnabled()).toBe(false);
    });
    it('ist nur mit "true" an', () => {
        vi.stubEnv('DEMO_LOGIN_ENABLED', 'true');
        expect(isDemoLoginEnabled()).toBe(true);
    });
});

describe('ALLOWED_EMAILS für Google-Login', () => {
    // Für den Test reichen E-Mail und Provider; die übrigen Auth.js-Felder spielen keine Rolle
    const signIn = authConfig.callbacks.signIn as unknown as (args: {
        user: { email?: string };
        account?: { provider: string };
    }) => Promise<boolean>;
    const google = { provider: 'google' };

    it('lässt ohne Liste alle Google-Konten zu', async () => {
        vi.stubEnv('ALLOWED_EMAILS', '');
        expect(await signIn({ user: { email: 'fremd@example.com' }, account: google })).toBe(true);
    });
    it('lässt eingetragene Adressen zu (Groß-/Kleinschreibung egal)', async () => {
        vi.stubEnv('ALLOWED_EMAILS', 'ich@example.com, Partner@Example.com');
        expect(await signIn({ user: { email: 'ICH@example.com' }, account: google })).toBe(true);
        expect(await signIn({ user: { email: 'partner@example.com' }, account: google })).toBe(true);
    });
    it('weist andere Adressen und fehlende E-Mail ab', async () => {
        vi.stubEnv('ALLOWED_EMAILS', 'ich@example.com');
        expect(await signIn({ user: { email: 'fremd@example.com' }, account: google })).toBe(false);
        expect(await signIn({ user: {}, account: google })).toBe(false);
    });
    it('betrifft den Demo-Login nicht (der hat seinen eigenen Schalter)', async () => {
        vi.stubEnv('ALLOWED_EMAILS', 'ich@example.com');
        expect(await signIn({ user: { email: 'demo-1@example.com' }, account: { provider: 'credentials' } })).toBe(true);
    });
});
