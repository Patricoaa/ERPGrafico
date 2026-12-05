---
id: 0179
title: La respuesta idempotente es del usuario y del recurso que la produjeron
status: Accepted
date: 2026-12-05
author: core-team
---

# 0179 — La respuesta idempotente es del usuario y del recurso que la produjeron

## Contexto

El registro de idempotencia se identificaba solo por clave y operación, así que una respuesta guardada podía
devolverse en un contexto distinto del que la produjo (#475).

## Decisión

Al leer un registro existente se exige el mismo usuario, y la huella de la petición incluye la ruta además del
cuerpo. Si no coincide se responde 409, sin ejecutar la operación ni devolver lo guardado. No cambia la
restricción única `(key, scope)` ni hay migración.

## Consecuencias

- Los clientes generan un UUID por intención, así que en uso normal nada cambia.
- Un registro creado antes de este cambio y reintentado después responde 409; caducan en 24 horas.
