import { describe, expect, it } from 'vitest';
import authConfig from '@/auth.config';

const jwt = authConfig.callbacks.jwt as (args: Record<string, unknown>) => Promise<Record<string, unknown>>;

describe('JWT-Callback (S7)', () => {
    it('setzt id und isDemo beim Login', async () => {
        const t = await jwt({ token: {}, user: { id: 'u1', isDemo: false } });
        expect(t).toMatchObject({ id: 'u1', isDemo: false });
    });
    it('ignoriert Client-Daten bei einem Session-Update', async () => {
        const t = await jwt({ token: { id: 'u1', isDemo: true }, user: undefined, trigger: 'update', session: { id: 'fremd', isDemo: false } });
        expect(t).toEqual({ id: 'u1', isDemo: true });
    });
});
