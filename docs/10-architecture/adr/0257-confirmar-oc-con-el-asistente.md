---
id: 0257
title: Una OC en borrador se confirma con el asistente de compra
status: Proposed
date: 2026-12-28
author: core-team
---

# 0257 — Confirmar una OC en borrador

**Relacionado:** ADR-0052 (checkout de compra), ADR-0215 (contratos recurrentes).

## Contexto

La ficha de una OC en borrador ofrecía «Confirmar orden» y «Editar orden». La primera respondía 400 sin avisar, porque no enviaba la `Idempotency-Key`; la segunda abría el asistente de compra, que al finalizar ya confirma la orden. Los borradores vienen sobre todo de contratos de monto variable, que nacen en $0: confirmarlos sin pasar por el asistente dejaría la OC sin monto.

## Decisión

- «Confirmar orden» abre el asistente, en la ficha y en el menú de la fila. «Editar orden» desaparece.
- Finalizar el asistente sobre un borrador existente pide `purchasing.confirm_purchaseorder`, en la pantalla y en `purchase_checkout`. Crear una OC nueva sigue pidiendo solo `add_purchaseorder`.
- La OC expone `subscription`, `subscription_period` y `subscription_invoice_type`. El asistente parte con el proveedor y el tipo de documento del contrato, y no ofrece iniciar otra suscripción.
- La OC de un contrato no se confirma con total cero.
- Su recepción lleva la fecha del período, como la de la tarea diaria. Si el período no ha llegado, queda diferida y la registra esa tarea. Si el mes contable del período ya cerró, lleva la fecha de hoy.

## Consecuencias

- Quien puede crear OC pero no confirmarlas ya no puede finalizar un borrador.
- `orders/{id}/confirm/` se mantiene en la API, sin uso en la pantalla.

## Alternativas consideradas

- Enviar la cabecera que faltaba y conservar los dos botones: rechazada; permitía confirmar en $0.
- Rechazar la recepción inmediata de un período futuro: rechazada; diferirla da el mismo resultado sin trabar la compra.
