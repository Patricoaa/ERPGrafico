const rawBaseURL = process.env.NEXT_PUBLIC_API_URL || '';

/**
 * Resuelve la URL completa del media para next/image.
 * - Si ya es URL absoluta (http/https/data), la retorna tal cual.
 * - Si es relativa (empieza con /), la combina con el host de la API.
 * - Retorna cadena vacía si no puede resolverse (el componente decidirá el fallback).
 */
export function resolveMediaUrl(path: string | null | undefined): string {
    if (path && (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:'))) {
        return path;
    }

    if (!path) {
        return '';
    }

    const backendHost = rawBaseURL.replace(/\/api\/?$/, '');

    const normalizedPath = path.startsWith('/') ? path : `/${path}`;

    return `${backendHost}${normalizedPath}`;
}
