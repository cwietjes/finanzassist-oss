'use client';

import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';

const FOCUSABLE =
    'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Stapel offener Dialoge: Escape schließt nur den obersten.
const openDialogs: HTMLElement[] = [];

function getFocusable(container: HTMLElement): HTMLElement[] {
    return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        el => !el.hasAttribute('hidden') && el.getClientRects().length > 0
    );
}

/**
 * Wiederverwendbare Dialog-Barrierefreiheit:
 * - Escape schließt (nur der oberste Dialog)
 * - Fokus wandert beim Öffnen in den Dialog (Element mit data-autofocus, sonst erstes fokussierbares)
 * - Tab/Shift+Tab bleibt im Dialog (Fokus-Trap)
 * - Fokus kehrt beim Schließen zum auslösenden Element zurück
 *
 * Nutzung: `const ref = useDialogA11y<HTMLDivElement>(isOpen, onClose);`
 * und am Dialog-Container `ref={ref} role="dialog" aria-modal="true" aria-label="..."`.
 * Der Container muss nur gerendert sein, wenn `isOpen` true ist.
 */
export function useDialogA11y<T extends HTMLElement = HTMLDivElement>(
    isOpen: boolean,
    onClose: () => void
): RefObject<T | null> {
    const containerRef = useRef<T | null>(null);
    const onCloseRef = useRef(onClose);

    useEffect(() => {
        onCloseRef.current = onClose;
    });

    useEffect(() => {
        if (!isOpen) return;
        const container = containerRef.current;
        if (!container) return;

        const previouslyFocused = document.activeElement as HTMLElement | null;
        openDialogs.push(container);

        if (!container.hasAttribute('tabindex')) container.setAttribute('tabindex', '-1');
        const preferred = container.querySelector<HTMLElement>('[data-autofocus]');
        (preferred ?? getFocusable(container)[0] ?? container).focus({ preventScroll: true });

        const onKeyDown = (e: KeyboardEvent) => {
            if (openDialogs[openDialogs.length - 1] !== container) return;

            if (e.key === 'Escape') {
                e.preventDefault();
                onCloseRef.current();
                return;
            }

            if (e.key !== 'Tab') return;
            const items = getFocusable(container);
            if (items.length === 0) {
                e.preventDefault();
                container.focus();
                return;
            }
            const first = items[0];
            const last = items[items.length - 1];
            const active = document.activeElement as HTMLElement | null;
            const outside = !active || !container.contains(active);

            if (e.shiftKey && (active === first || active === container || outside)) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && (active === last || outside)) {
                e.preventDefault();
                first.focus();
            }
        };

        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('keydown', onKeyDown);
            const idx = openDialogs.indexOf(container);
            if (idx !== -1) openDialogs.splice(idx, 1);
            if (previouslyFocused && document.contains(previouslyFocused)) {
                previouslyFocused.focus({ preventScroll: true });
            }
        };
    }, [isOpen]);

    return containerRef;
}
