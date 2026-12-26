---
id: 0246
title: La pantalla «Hoy» y los datos de «mi trabajo»
status: Proposed
date: 2026-12-25
author: fullstack-team
---

# 0246 — La pantalla «Hoy»

**Enmienda:** ADR-0242 (el inicio depende de los permisos). **Origen:** dirección A («Mesa de trabajo por rol») de la auditoría UI/UX del 2026-12-24, épica #873.

## Contexto

Hoy cada persona aterriza en un módulo y debe recorrer listas para saber qué le toca. El operador quiere ver lo atrasado y lo que vence hoy; gerencia quiere ver qué espera su aprobación, qué falta facturar y cómo va la caja. Ningún dato nuevo hace falta en la base: faltan contadores y filtros de servidor baratos.

## Decisión

1. **Una ruta `/hoy`** compuesta por bloques que se muestran según permisos, no según nombre de puesto (misma regla que ADR-0242). Un bloque sin permiso no se monta ni pide datos.
2. **Bloques**:
   - *Mi trabajo* (`production.view_workorder`): atrasadas, para hoy, asignadas a mí y cola por etapa.
   - *Por decidir* (gerencia): tareas de la bandeja pendientes de la persona o de su grupo, con el total real.
   - *Por facturar* y *Caja* (`sales`, `treasury`): órdenes sin factura emitida y sesiones de caja abiertas.
3. **Datos de servidor**, sin lógica en el cliente:
   - `GET /api/production/orders/today/` → `{date, overdue, due_today, mine, by_stage}` sobre las OT en proceso. La fecha es la local del servidor (`timezone.localdate()`).
   - Filtros de lista `?overdue=true` y `?due_today=true` (OT en proceso con fecha estimada vencida o de hoy), que usan los enlaces de cada contador y las pestañas «Atrasadas» y «Para hoy» de Producción.
4. `getHomeUrl` pasa a devolver `/hoy` para quien tenga algún bloque; el resto sigue con la regla de ADR-0242. Ctrl K gana destinos de pantallas y acciones.

## Consecuencias

- Todo contador es un `COUNT` con filtros indexados por estado y fecha; no hay N+1 (I14).
- Un puesto nuevo obtiene su «Hoy» por sus permisos, sin configuración.
- El criterio «en proceso» deja fuera borradores y terminadas: un borrador no está atrasado.
- Si la persona no tiene ningún bloque, `/hoy` redirige a la regla anterior.
