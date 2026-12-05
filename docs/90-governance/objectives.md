---
layer: 90-governance
doc: objectives
status: active
owner: core-team
last_review: 2026-12-05
---

# Objetivos

Aspiraciones que el código **todavía no cumple**. No son reglas: no bloquean un PR ni forman parte de la
lectura de entrada de un agente ([ADR-0176](../10-architecture/adr/0176-fuente-unica-de-reglas.md)).
Cuando un objetivo se cumpla y tenga cómo verificarse, vuelve a [GOVERNANCE.md](GOVERNANCE.md) con su
número original.

Las cifras son del 2026-12-04 y salen de búsquedas por patrón: son indicios.

| Número | Objetivo | Deuda medida | Para promoverlo |
|--------|----------|--------------|-----------------|
| G33 | El esquema Zod vive en un `schema.ts` junto a su formulario. | ~33 componentes definen `z.object` dentro. | Control que impida esquemas nuevos dentro de componentes. |
| G39 | Las lecturas complejas viven en `selectors.py` y `get_queryset()` las llama. | ~20 de 58 `get_queryset` consultan el ORM directamente. | Ratchet sobre `get_queryset` con ORM. |
| G44 | Todo endpoint está documentado en [api-contracts.md](../20-contracts/api-contracts.md). | ~10 de 88 recursos registrados no aparecen. | Generar o comprobar el inventario desde el código. |
| G52 | Cobertura: ver los objetivos por capa en [testing.md](../40-quality/testing.md). | CI exige 22% de líneas y 14% de ramas en frontend; el backend no tiene mínimo. | Subir el mínimo de CI a medida que crezca la cobertura. |
