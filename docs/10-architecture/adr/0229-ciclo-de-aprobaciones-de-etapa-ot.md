---
id: 0229
title: Requisitos y ciclo de vida de las aprobaciones de etapa de la OT
status: Proposed
date: 2026-12-16
author: fullstack-team
---

# 0229 — Aprobaciones de etapa de la OT

## Contexto

Con «diseño requerido», aprobar la Pre-Impresión exigía una confirmación (`design_approved`) que la API no informaba: la pantalla nunca la mostraba y la etapa no se podía aprobar. Además, al retroceder y volver a avanzar, las aprobaciones posteriores quedaban canceladas (y el avance las ignoraba) o reabiertas sin registro (y quien ya había aprobado no podía volver a hacerlo).

## Decisión

1. **Requisitos.** Con `design_needed`, `WorkOrder.approval_requirements` pide `comment` (nota no vacía) y `evidence` (al menos un adjunto). Se retira la confirmación `design_approved`; los eventos históricos la conservan. `design_needed` queda fijo desde que empieza la Pre-Impresión.
2. **Contrato.** `workflow_tasks[]` de la OT incluye `requirements`. La bandeja (`/workflow/tasks/`) no: aprobar una etapa de OT se hace en la OT; desde la bandeja solo se rechaza (enmendado por [ADR-0262](0262-bandeja-tarjeta-unica-y-codigo-del-registro.md): también se rechaza en la OT).
3. **Ciclo nuevo al entrar.** Entrar a una etapa deja su aprobación pendiente y registra `REOPENED` si había una decisión o estaba cancelada.
4. **Nada se salta.** Una aprobación `CANCELLED` de la etapa actual bloquea el avance, igual que una pendiente o rechazada.
5. **Reinicio en la etapa.** `POST /production/orders/{id}/restart_approval/ {reason}` reabre una aprobación rechazada o cancelada de la etapa actual (permiso `production.change_workorder`).

## Consecuencias

- Las OT que hoy están en una etapa con su aprobación cancelada quedan detenidas hasta reiniciarla.
- Las que ya avanzaron saltándose una aprobación no se corrigen solas: la fase de integridad de datos las lista.
