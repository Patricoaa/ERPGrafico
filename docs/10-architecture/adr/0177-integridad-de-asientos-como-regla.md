---
id: 0177
title: Integridad de asientos como regla verificada
status: Accepted
date: 2026-12-05
author: core-team
---

# 0177 — Integridad de asientos como regla verificada

## Contexto

Desde #478, #479 y #481 hay controles que protegen los asientos contables, pero `GOVERNANCE.md`, la fuente
única de reglas (ADR-0176), no los menciona. Un agente no puede saber que existen hasta que le fallan.

## Decisión

Se agregan dos reglas `verificada`:

- **G59:** un asiento se publica solo por `JournalEntryService.post_entry`; las excepciones actuales están
  congeladas en una lista que solo disminuye.
- **G60:** un asiento que afecta saldos cuadra, tiene dos apuntes o más, sin negativos ni apuntes dobles.

## Consecuencias

- G59 es un análisis estático: no ve un estado guardado en una variable, `bulk_update` ni SQL directo.
- G60 bloquea en CI solo para lo que los tests ejercitan, y tiene una lista heredada de excepciones
  (retirada el 2026-12-08 al cerrar #486; queda solo la marca `invalid_ledger`). En una
  base real lo informa `audit_document_integrity`, que se ejecuta a mano.
- Totales de documentos: [ADR-0202](0202-totales-de-documentos-como-regla-medida.md). Stock y tesorería siguen fuera (#488).
