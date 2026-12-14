---
id: 0220
title: El wizard de compra es un modal, y su paso de proveedor permite crear contactos
status: Proposed
date: 2026-12-14
author: core-team
---

# 0220 — El wizard de compra es un modal

**Relacionado:** ADR-0143 (wizard sobre `Drawer` + `DrawerLayout`), ADR-0218 (superficie de modales).

## Contexto

`PurchaseCheckoutWizard` se abría como `Drawer` embebido a pantalla completa y, desde la lista de órdenes, como pestaña del espacio de trabajo. La compra es una operación que se completa y se cierra, como el cierre de venta, que ya es un modal. Además, el paso de proveedor usaba `ContactCardGrid` sin `creatable`: un proveedor nuevo obligaba a salir de la compra.

## Decisión

- `PurchaseCheckoutWizard` usa `BaseModal` (`size="full"`, `variant="wizard"`, `asDialog`) + `DrawerLayout`, en todas sus entradas. Conserva rieles, pestaña «Relaciones», pie y validación por paso.
- Un clic fuera del modal no lo cierra, para no descartar lo ingresado. Se cierra con «Cancelar», la X o `Esc`.
- `?modal=new` ya no registra una pestaña de panel.
- El paso de proveedor pasa `creatable` a `ContactCardGrid`.
- Reemplaza a ADR-0143 solo en lo que toca al wizard de compra; el de notas no cambia.

## Consecuencias

- Una compra a medias ya no se puede dejar en una pestaña mientras se consulta otra pantalla.
