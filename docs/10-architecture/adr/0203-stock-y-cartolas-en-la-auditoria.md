---
id: 0203
title: Stock y cartolas en la auditoría de integridad
status: Accepted
date: 2026-12-09
author: core-team
---

# 0203 — Stock y cartolas en la auditoría de integridad

Issue #488 (segunda y última entrega). Continúa [ADR-0177](0177-integridad-de-asientos-como-regla.md) y
ADR-0202 (totales de documentos).

## Contexto

Quedaban fuera de la auditoría el stock contra sus movimientos y los saldos de tesorería. Se midió con
la suite de tests (1995 tests, plugin de solo lectura al cierre de cada uno): el stock fuera de regla
aparecía solo donde un test escribía `Stock` a mano, porque cada `StockMove` ya crea y actualiza su fila.
El servidor de desarrollo no tiene documentos y no sirve para medir.

## Decisión

1. **Stock** (`inventory/integrity.py`, umbral en `audit_document_integrity`):
   **S1** `Stock.quantity` = entradas − salidas de los movimientos hacia y desde ubicaciones INTERNAL de la
   bodega; **S1b** un producto con movimientos netos tiene su fila; **S2** la existencia no es negativa
   (el sistema valida «Stock insuficiente» antes de una salida).
2. `Stock.reserved_quantity` **no se revisa**: ningún código la escribe, así que cualquier regla sobre ella
   mediría solo la existencia.
3. **Cartolas** (`treasury/integrity.py`): **T2** apertura + abonos − cargos = cierre, con tolerancia de 0,01.
   Es un **aviso**, no un umbral: la importación ya acepta una cartola inconsistente con una advertencia y
   descarta líneas repetidas, así que lo guardado puede no sumar a propósito. No se revisa la cadena de
   saldos línea a línea: el banco no garantiza ese orden y la importación no lo valida.
4. Los contadores de `POSSession` quedan fuera: las sesiones con libro de caja no los usan (ADR-0109).
5. Como los totales de documentos, **no bloquean en CI**: se informan con `audit_document_integrity` y
   `--strict` falla en S1, S1b y S2.

## Consecuencias

- Cierra #488 en reglas y auditoría; bloquear en CI exige antes que los fixtures dejen de escribir
  `Stock` y totales a mano (unos 300 tests).
- Una base real con ventas por debajo de cero verá `STOCK-S2`. Si el negocio llegara a permitir existencia
  negativa, la regla S2 se retira aquí y se documenta.
