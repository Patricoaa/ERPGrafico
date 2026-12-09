---
id: 0189
title: Excepciones de permiso declaradas y caja sin escritura genérica
status: Accepted
date: 2026-12-08
author: core-team
---

# 0189 — Excepciones de permiso declaradas y caja sin escritura genérica

Issue #490.

## Contexto

G40 pedía el permiso estándar en cada vista, sin control. `POSSessionViewSet` lo reemplazaba por «basta
estar autenticado» sobre un `ModelViewSet`: se comprobó que un usuario sin permisos podía editar y borrar
una sesión de caja abierta, unirse a ella y pasar la autorización para registrar movimientos de efectivo.

## Decisión

1. Las sesiones de caja no tienen `POST` / `PUT` / `PATCH` / `DELETE` genéricos (`ReadOnlyModelViewSet`).
2. `open_session`, `join_session`, `register_manual_movement`, `identify_operator` y `release_operator`
   exigen `treasury.add_treasurymovement`.
3. Toda vista o acción que se aparte de `StandardizedModelPermissions` / `require_perms`, o que decida sus
   permisos con `get_permissions`, se declara con su motivo en `PERMISSION_EXCEPTIONS`
   (`backend/core/tests/test_rbac_action_coverage.py`). Una entrada sin uso también falla.

## Consecuencias

- Ruptura de API sin periodo paralelo (G48): la web no usaba las operaciones retiradas.
- Quien opere la caja necesita el permiso en la cuenta con que inicia sesión el dispositivo. Lo traen los
  roles Ventas, Administración y Finanzas y Tesorero. No lo traen Gerencia, Bodega y Despacho (que puede
  seguir figurando como operador) ni los demás: si esa cuenta inicia sesión en el equipo, hay que dárselo.
- Una sesión multiusuario ya abierta en un equipo sin el permiso no puede identificar operadores: se
  asigna el permiso o la cierra un superusuario.
- No cubre el cobro: ventas y facturas aceptaban una sesión abierta con sus propios permisos; lo resuelve [ADR-0201](0201-cobrar-en-caja-exige-pertenecer.md) (#578).
- La interfaz aún no avisa de la falta del permiso (#579).
- El control comprueba que la excepción esté declarada, no que su motivo siga siendo cierto: si cambia la
  lógica de un `get_permissions` ya declarado, lo cubre la revisión humana. Tampoco detecta una subclase
  de `StandardizedModelPermissions` que la debilite, `as_view(permission_classes=…)` en las rutas ni vistas
  Django sin DRF.
- Quedan abiertos: lectura de sesiones (#575), permiso de cierre (#576), la lectura de la bitácora de
  acciones (#581) y la precisión de algunos motivos de excepción (#580).

## Alternativas

- Exigir `change_possession` / `delete_possession`: seguiría permitiendo alterar a mano el historial de caja.
- Permiso nuevo «operar caja»: más preciso, pero obliga a reasignar roles a los usuarios existentes.
