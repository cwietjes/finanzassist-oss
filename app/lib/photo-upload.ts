/**
 * Regeln für ein Beleg-Foto, das nachträglich zu einem Eintrag hinzugefügt wird.
 * Reine Funktionen, ohne Dateisystem – damit sie testbar sind.
 */

export const MAX_PHOTO_BYTES = 25 * 1024 * 1024;

const IMAGE_EXT = /\.(jpe?g|png|webp|heic|heif)$/i;
const IMAGE_TYPES = /^image\/(jpeg|png|webp|heic|heif)$/i;

export type PhotoKind = 'image' | 'pdf';

/** Art der Datei, anhand von Endung und MIME-Typ. null = nicht erlaubt. */
export function photoKind(name: string, type: string): PhotoKind | null {
    if (type === 'application/pdf' || /\.pdf$/i.test(name)) return 'pdf';
    if (IMAGE_TYPES.test(type) || IMAGE_EXT.test(name)) return 'image';
    return null;
}

/** Fehlermeldung für eine ungeeignete Datei, sonst null. */
export function validatePhoto(file: { name: string; type: string; size: number }): string | null {
    if (!file.size) return 'Die Datei ist leer.';
    if (file.size > MAX_PHOTO_BYTES) return 'Die Datei ist größer als 25 MB.';
    if (!photoKind(file.name, file.type)) return 'Erlaubt sind Fotos (JPG, PNG, WebP, HEIC) und PDF.';
    return null;
}

/** HEIC/HEIF – iPhone-Fotos, die vor dem Speichern in JPEG umgewandelt werden. */
export function isHeic(name: string, type: string, head: Buffer): boolean {
    const brand = head.subarray(4, 12).toString('latin1');
    return /^ftyp(heic|heix|hevc|hevx|mif1|msf1)/.test(brand) || /\.hei[cf]$/i.test(name) || /image\/hei[cf]/i.test(type);
}
