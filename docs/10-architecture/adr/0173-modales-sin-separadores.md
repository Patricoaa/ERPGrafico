---
id: 0173
title: Modales sin separadores entre cabecera, cuerpo y pie por defecto
status: Proposed
date: 2026-12-03
author: core-team
---

# 0173 — Modales sin separadores entre cabecera, cuerpo y pie por defecto

## Contexto

`BaseModal` añadía bordes inferiores y superiores a cabecera y pie. Varios consumidores eliminaban esos bordes con `headerClassName="border-b-0"` y `footerClassName="border-t-0"`, mientras otros mantenían la regla heredada. La excepción estaba más extendida que la norma y obligaba a repetir clases en cada modal.

## Decisión

- La cabecera y el pie de `BaseModal` no llevan líneas divisorias por defecto.
- La separación visual se expresa mediante el ritmo del layout, el fondo del footer y la geometría de la superficie.
- `headerClassName` y `footerClassName` pueden introducir una excepción documentada, pero no deben contener los overrides redundantes `border-b-0` ni `border-t-0`.
- La variante `transaction` conserva su fondo y continúa sin borde superior/inferior.
- Las variantes `wizard` y `form-tabs` no restauran bordes de cabecera automáticamente.
- Este patrón se aplica a modales flotantes y a su instancia persistente cuando `BaseModal` usa el marco de panel.

## Contrato de implementación

La autoridad técnica vive en `components/shared/BaseModal.tsx` y en [component-modal.md](../../20-contracts/component-modal.md). Los consumidores no deben reconstruir la regla con clases locales.

El test de contrato de `close-button.contract.test.ts` verifica:

- `BaseModal` no añade `border-b` ni `border-t` predeterminados.
- Los consumidores no usan los overrides redundantes `border-b-0` ni `border-t-0`.

## Consecuencias

- Modales más limpios y consistentes sin líneas entre regiones.
- Menos clases visuales duplicadas en features.
- Una excepción futura queda visible y no se confunde con el comportamiento predeterminado.

## Alternativas consideradas

- Mantener bordes como default: descartada porque obliga a repetir clases negativas en modales compuestos y produce una API visual inconsistente.
- Permitir overrides arbitrarios sin test: descartada porque perpetúa el drift visual que esta regla pretende cerrar.
