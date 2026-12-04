/** Fehlermeldung aus einem beliebigen geworfenen Wert ('' wenn keine vorhanden). */
export function errMsg(error: unknown): string {
    if (error instanceof Error) return error.message;
    if (typeof error === 'object' && error && 'message' in error) {
        return String((error as { message: unknown }).message ?? '');
    }
    return typeof error === 'string' ? error : '';
}
