---
id: 0180
title: Ciclos de importación del frontend: trinquete y meta de cero
status: Accepted
date: 2026-12-05
author: core-team
---

# 0180 — Ciclos de importación del frontend: trinquete y meta de cero

## Contexto

770 de 1.847 archivos formaban un solo ciclo de imports en ejecución, que cruzaba 23 features; en julio
de 2026 eran 441 (#496). Dentro de un ciclo, que un módulo encuentre inicializado lo que lee al evaluarse
depende de por dónde se entre: dos definiciones de entidad lanzaban `TypeError` si eran el primer módulo
importado.

I3 no lo impide: obliga a importar otra feature por su barrel, y los barrels amplifican el ciclo. Si cada
import apuntara al archivo que declara el símbolo, quedarían 38 archivos en ciclo.

## Decisión

La meta es **cero ciclos de imports estáticos en ejecución**. Los imports de solo tipos y los `import()`
no cuentan.

`frontend/lib/__tests__/import-cycles.contract.test.ts` congela cuatro listas que solo pueden encogerse:

| Lista | Regla | Al crear |
|---|---|---|
| `upward` | `components`, `hooks`, `contexts`, `lib` y `types` no importan `features` | 36 |
| `own-barrel` | Un archivo no importa el barrel que lo contiene | 61 |
| `back-feature` | Una feature solo importa features situadas después en el orden declarado | 61 |
| `design-cycle` | Ningún archivo nuevo en un ciclo que no dependa de barrels | 38 |

Orden de features (`FEATURE_ORDER` en el test): profile, credits, partners, contacts, pos, orders, sales, notes, billing, purchasing, settings, users, hr, production, inventory, finance, treasury, accounting, tax, _shared, documents, workflow, comments, notifications, audit, realtime. Lo calculó una búsqueda local que minimiza los imports en contra (2026-12-06: 35 sobre 61 que daba el orden inicial, los 17 pares con dependencia en ambos sentidos); cambiarlo es válido si el total de excepciones no sube.
Una feature nueva con dependencias debe añadirse.

Una definición derivada de una entidad (`views`, columnas recortadas) que se lea a nivel de módulo se
declara en el archivo de la entidad.

## Estado final (F6, 2026-12-06)

Con las listas vacías (`back-feature`, `own-barrel` y `design-cycle` en 0; `upward` reducida a solo dos
imports de `features/realtime` desde `/hooks`, que no forman ciclo) el grafo de ejecución no tiene ninguna
componente cíclica. Las listas y el orden de features eran andamiaje: se retiran y
`import-cycles.contract.test.ts` queda con una sola comprobación, que **no exista ninguna componente
cíclica de imports en ejecución**. Si falla, el mensaje nombra los archivos del ciclo. Las técnicas que lo
vaciaron: mover la pieza genérica a `/hooks` o `lib` con reexporte desde la feature, claves raíz
compartidas en `lib/query-roots.ts`, y `React.lazy` + `Suspense` para componentes (ADR-0181).

El orden de features deja de ser una regla vigente: ya no se comprueba. Evitar un ciclo no exige respetarlo.

## Consecuencias

- El acoplamiento deja de crecer sin que nadie lo vea. El test tarda unos 17 s.
- Mientras `back-feature` tenga entradas, un import a favor del orden todavía puede abrir un recorrido
  circular nuevo combinándose con ellas. La garantía completa llega con la lista vacía.
- Al llegar a cero, las listas se reemplazan por una sola comprobación: ninguna componente cíclica (hecho en F6, ver «Estado final»).

Línea base (2026-12-05): 773 archivos en ciclo; mediana de 1.378 módulos propios alcanzables por página
(161 páginas); 1.380 desde `app/layout.tsx`; paso `Build` de CI, 1 min 47 s. No se midió la memoria.

## Alternativas consideradas

- **`import/no-cycle` de ESLint:** informa por arista; con una componente de este tamaño la lista de
  excepciones no sería manejable. No se probó.
- **Contar archivos en ciclo como límite:** sube al añadir una exportación legítima a un barrel.
- **Varias entradas públicas por feature en lugar de un barrel (cambia I3):** no se decide aquí. En
  simulación, junto con `upward` en cero dejaba 3 archivos en ciclo. Se evalúa tras vaciar `upward` y
  `own-barrel`. Separar cada barrel solo en `.tsx` y `.ts` no sirve (747 archivos).

## References

- Issue #496.
- [component-entity-view.md](../../20-contracts/component-entity-view.md).
