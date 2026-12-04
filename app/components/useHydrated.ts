import { useSyncExternalStore } from 'react';

const noopSubscribe = () => () => {};

/**
 * true im Browser nach der Hydration, false beim Server-Rendering.
 * Ersetzt das Muster `useEffect(() => setIsMounted(true), [])`, z. B. für
 * Datumsformatierung, die auf Server und Client unterschiedlich ausfallen kann.
 */
export function useHydrated(): boolean {
    return useSyncExternalStore(noopSubscribe, () => true, () => false);
}
