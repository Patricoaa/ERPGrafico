---
id: 0259
title: El libro mayor de un informe se abre en la pestaña de la cuenta
status: Accepted
date: 2026-12-28
author: core-team
---

# 0259 — Libro mayor en la ficha de cuenta

**Relacionado:** ADR-0101 (pestañas), ADR-0168 (navegación de documentos), ADR-0170 (`EntityDrawer`), ADR-0252 (drawers sobre un modal).

## Contexto

Una cuenta del balance general o del estado de resultados abría `LedgerDrawer`, un drawer inferior con el mismo libro mayor que ya tiene la ficha de cuenta. Tapaba el informe, solo mostraba una cuenta a la vez y empezaba en el mes en curso aunque el informe cubriera otro período, así que los montos no cuadraban.

## Decisión

- La cuenta se abre con `useNavigator().open` como pestaña del espacio de trabajo, en Libro Mayor y con el período del informe. El informe queda en la pestaña de la página.
- La ficha de cuenta reconoce la vista `ledger` y `ledger:AAAA-MM-DD:AAAA-MM-DD`; también sirve en el enlace `?open=…&view=…`.
- Abrir con una vista un registro que ya tiene pestaña la activa en esa vista. Antes se ignoraba.
- La pestaña Libro Mayor ofrece Imprimir y Descargar PDF y muestra el error de carga, como hacía el drawer.
- Se elimina `LedgerDrawer`.
- En el detalle dentro del cierre anual (`hideToolbar`) las cuentas no se abren: la pestaña quedaría detrás del modal.

## Consecuencias

- Se pueden tener abiertas varias cuentas del mismo informe.
- Hay una sola pantalla de libro mayor.

## Enmienda 1 (2026-12-28)

- El asiento de un movimiento se abre como pestaña (`useNavigator`), no como drawer sobre la cuenta.
- La pestaña recuerda la vista en que quedó la ficha (`setEntityView`): al volver a la cuenta siguen el libro mayor y su período.
- La columna de texto del libro mayor es la **Glosa** del asiento (`JournalEntry.description`), como en el PDF. Antes mostraba la etiqueta del apunte, que puede venir vacía.

## Alternativas consideradas

- Modal `3xl` con el libro mayor: rechazada; mantenía la segunda copia, tapaba el informe y solo mostraba una cuenta.
