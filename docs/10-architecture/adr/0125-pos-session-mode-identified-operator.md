---
id: 0125
title: Modo de caja multiusuario y operador identificado en el POS
status: Accepted
date: 2026-11-10
author: backend-team
---

# 0125 — Modo de caja multiusuario y operador identificado en el POS

**Relacionado:** ADR-0122 (eliminación del PIN de POS), ADR-0091 (edit policy), ADR-0121 (panel de ventas del POS). Spec: `docs/superpowers/specs/2026-11-10-pos-modo-multiusuario-operador-design.md`.

**Ajustado por:** ADR-0193 (elegibilidad de quien abrió para cerrar), ADR-0195 (quien se une hereda el modo).

## Contexto

El POS atribuye todo a `request.user`, la cuenta que inició sesión en el dispositivo: borradores, ventas (`salesperson`), retiros y movimientos (`created_by`), cierre (`closed_by`) e historial (`simple_history`). En cajas compartidas varias personas operan sobre un único login que dura días, así que no se sabe quién hizo cada cosa. El ADR-0122 eliminó el PIN, único mecanismo que separaba persona de login.

## Decisión

1. **Modo de caja por dispositivo.** El modo no es de la sesión sino del *dispositivo* (la cuenta que abre la sesión o se une a ella): `POSSessionDevice(session, user, mode)` con `mode` ∈ {`SINGLE` (defecto), `MULTI`}. Cada dispositivo elige el suyo en el wizard al abrir (`open_session`) o al unirse (`POST pos-sessions/{id}/join_session/`), de modo que una misma sesión puede tener un dispositivo `SINGLE` y otro `MULTI`. La sesión expone `my_mode` (el del dispositivo que consulta). Un dispositivo sin registro opera `SINGLE`. `SINGLE` no cambia en nada. Unirse de nuevo con otro modo reemplaza el anterior. El dispositivo se identifica por la cuenta autenticada, así que dos navegadores con la misma cuenta comparten modo.
2. **Operador identificado (solo `MULTI`).** Cada transacción inicializadora exige un *pase de operador* (`POSOperatorPass`): crear/retomar un borrador, registrar un retiro o movimiento, cerrar la sesión y modificar un documento desde los drawers de ventas. El pase se emite con `POST pos-sessions/{id}/identify_operator/`, viaja en el header `X-POS-Operator-Pass` (guardado como sha256), va atado a sesión, operador, cuenta del dispositivo, pestaña (`tab_key` = clave del bloqueo de borradores), propósito y destino.
3. **Vida del pase.** Emitir un pase invalida el anterior de la misma sesión y pestaña. Borrador: vive mientras la pestaña conserve el bloqueo (30 min sin destino). Movimiento y cierre: un solo uso, vencen a los 5 min. Documento: termina al salir de él.
4. **Rechazo.** Sin pase válido el backend responde 403; por el manejador global de errores el código queda en `error.details.code = "pos_operator_required"` junto a `error.details.purpose`. El cliente abre el selector y reintenta con una `Idempotency-Key` nueva.
5. **Atribución.** En `MULTI` el actor es el operador; en `SINGLE`, `request.user`. La regla «solo quien abrió o un superusuario cierra» (#233) se evalúa contra el operador.
6. **Seguimiento.** `SaleTrackingEvent` (app `sales`) guarda quién tocó cada paso del borrador (una fila por borrador y paso, actualizada en sitio), pasa a la orden al cobrar (+ evento `CHECKOUT`) y suma una fila por cada edición posterior desde los drawers. Se expone en `GET sales/orders/{id}/tracking/`; por ahora el frontend no lo muestra (se retiró la pestaña «Seguimiento» de la ficha de la orden).
7. **Primera edición = registro de buena fe.** El operador se elige de una lista; no hay secreto. Cualquiera puede elegir el nombre de otro y la interfaz no lo presenta como verificación. `POSOperatorService.verify_identity` es el único punto donde entrarán PIN y tarjeta; esa edición **reemplazará** este ADR (y completará lo que el ADR-0122 quitó).
8. `simple_history` sigue registrando la cuenta del dispositivo; el operador se obtiene del seguimiento y de los pases (que no se borran).

## Consecuencias

- Las cajas de un solo usuario no cambian (ningún modal, clic ni espera extra).
- En `MULTI` la exigencia vive en el backend: llamar a la API sin pase falla aunque se salte la pantalla.
- Riesgo asumido: en un dispositivo `MULTI` solo un operador igual a la cuenta que abrió la sesión (o un superusuario) puede cerrarla.
- Cerrar una sesión `MULTI` desde el listado de sesiones (fuera de la pantalla del POS) no tiene selector y devuelve el 403; se cierra desde el POS.
- Límite conocido: la exigencia de operador al modificar documentos (`DOCUMENT_EDIT`) depende de que el cliente envíe `X-POS-Document-Context`; son endpoints generales del ERP, así que llamar a la API sin ese header no pide pase. El destino del pase tampoco se contrasta con el documento de la URL.
- `SaleTrackingEvent` y `POSOperatorPass` son registros de auditoría con sus propias fechas; están exentos de `TimeStampedModel`.
- Tras un pase superado por otra identificación en la misma pestaña, la siguiente modificación vuelve a pedir operador; el carrito en pantalla no se pierde.

## Alternativas

- **PIN/tarjeta desde el inicio:** descartado por el dueño del producto para la primera edición.
- **Token firmado en lugar de fila:** no permite invalidar al emitir otro ni sirve de registro.
- **Cambiar el modo a mitad de sesión:** fuera de alcance; se cierra y se abre otra.

## Adenda — retiro de socio y cierre desde la lista de sesiones

- El retiro de socio es una transacción propia con propósito `PARTNER_WITHDRAWAL` (pase de un solo uso, 5 min, ligado al borrador); ya no queda cubierto por el pase `DRAFT` del carrito.
- El cierre de sesión desde la lista de sesiones (fuera de `POSProvider`) pide operador igual que desde el menú del POS, mediante `SessionOperatorGate` + `GatedSessionCloseModal` (resuelve #243).
