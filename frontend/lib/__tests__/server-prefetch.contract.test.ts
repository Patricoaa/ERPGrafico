/**
 * ADR-0223: los datos se cargan en el cliente. Adelantarlos desde el servidor es una excepción
 * medida que se anota en el ADR y en `EXCEPTIONS`.
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** Rutas (relativas a `frontend/`) con adelanto aprobado. */
const EXCEPTIONS: string[] = [];

// El token de sesión solo se lee en el servidor con `next/headers`; `revalidate` cachea la respuesta.
const SERVER_READ = /\bserverFetch\b|from ['"]next\/headers['"]|\brevalidate\b\s*[:=]\s*[1-9]/;

function sources(dir: string): string[] {
    return readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
        const rel = `${dir}/${entry.name}`;
        if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sources(rel);
        return /\.tsx?$/.test(entry.name) ? [rel] : [];
    });
}

describe('server prefetch contract (ADR-0223)', () => {
    it('solo las excepciones anotadas leen datos desde el servidor', () => {
        const offenders = ['app', 'components', 'features', 'hooks', 'lib']
            .flatMap(sources)
            .filter((file) => SERVER_READ.test(readFileSync(path.join(root, file), 'utf8')));

        expect(offenders.sort()).toEqual([...EXCEPTIONS].sort());
    });
});
