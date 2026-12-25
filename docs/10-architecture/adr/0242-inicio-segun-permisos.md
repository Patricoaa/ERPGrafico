---
id: 0242
title: El inicio depende de los permisos de la persona
status: Proposed
date: 2026-12-25
author: fullstack-team
---

# 0242 — El inicio depende de los permisos de la persona

## Contexto

La auditoría de interfaz de 2026-12-24 encontró que el logo llevaba siempre al Plan de Cuentas y que
`/` abría el primer módulo visible en un orden que empezaba por contabilidad. Contactos no declaraba
permiso, así que los puestos de producción y diseño empezaban ahí y recibían un error 403.

## Decisión

- `getHomeUrl(can)` (`frontend/lib/module-registry.ts`) decide el inicio. Lo usan `/` y el logo.
- El inicio es el primer módulo donde la persona **trabaja**: puede abrirlo y tiene su
  `workPermission` (un permiso de escritura). Si solo consulta, es el primero que puede abrir.
- Orden: producción, inventario, ventas, compras, contabilidad, tesorería, RR. HH., finanzas,
  contactos, seguridad, configuración. Quien opera varios (gerencia, superusuario) empieza en
  las órdenes de trabajo.
- Sin acceso a ningún módulo, `/` lleva a `/403`.
- Contactos exige `contacts.view_dashboard_contacts` en el menú y en sus rutas. El permiso ya forma
  parte de `contacts.read`.
- `ModuleGuard` no monta los hijos si falta el permiso, para no pedir datos que el servidor rechaza.

## Consecuencias

- La regla mira permisos, no nombres de puesto: un puesto nuevo obtiene su inicio sin configurarlo.
- Un puesto con `contacts.view_contact` como permiso suelto, sin `contacts.read`, deja de ver Contactos
  en el menú hasta que se le agregue el paquete.
- La pantalla «Hoy» (dirección A de la auditoría) reemplazará estos destinos dentro de `getHomeUrl`.

Enmienda a ADR-0162 (el enlace del logo).
