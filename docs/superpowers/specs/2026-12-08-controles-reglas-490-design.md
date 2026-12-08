# Controles para reglas sin verificar (issue #490) — diseño

Fecha: 2026-12-08.

## Intención

Automatizar solo las reglas donde fallar sale caro o el control es casi gratis, sin bloquear por deuda
heredada, y dejar la documentación diciendo lo que de verdad ocurre.

Hallazgo que lo vuelve urgente: un usuario sin permisos puede modificar (200) y borrar (204) una sesión de
caja abierta por `PATCH` / `DELETE /api/treasury/pos-sessions/{id}/`. Comprobado con una prueba desechable.

## Metas, no metas y anti-metas

- Meta: cerrar el hueco de caja; dar control a G40, G43, G31, G11 y G47; alinear documentos.
- No es meta: automatizar las otras 31 reglas, ni pagar la deuda heredada de N+1.
- Fracaso: el punto de venta deja de operar, o un control da falsas alarmas y se termina saltando.

## Enfoques considerados

1. **Dos entregas** (elegido): primero caja + control de permisos; luego los otros cuatro. El arreglo
   urgente se revisa solo y entra antes.
2. Solo caja y permisos: barato, pero deja el resto igual que hoy.
3. Todo junto: un solo trámite, difícil de revisar y retrasa el arreglo.

## Entrega 1: caja y permisos (G40)

- `POSSessionViewSet` pasa a solo lectura más sus acciones propias. `POST`, `PUT`, `PATCH` y `DELETE`
  genéricos responden 405. La web no los usa (solo `GET` y las acciones).
- Alternativa descartada: exigir `change_possession` / `delete_possession`. Seguiría permitiendo editar a
  mano montos de apertura o borrar historial de caja, algo que ningún flujo necesita.
- Control: en `core/tests/test_rbac_action_coverage.py`, toda vista (o acción) que no use
  `StandardizedModelPermissions` ni `require_perms`, o que reemplace `get_permissions`, debe estar en una
  lista con su motivo. La lista no admite entradas huérfanas. Hoy son unas 35 vistas y 4 acciones.
- Cada una se lee antes de anotarla. Si alguna deja escribir a cualquier usuario autenticado sin
  otra protección, se informa antes de decidir; no se anota como normal.
- ADR-0189: sesiones de caja sin escritura genérica (cambio de API pública) y lista de excepciones.

## Entrega 2: otros cuatro controles

| Regla | Control | Límite conocido |
|-------|---------|-----------------|
| G43 | Test que recorre las rutas: cada vista con listado está en «cubierta» (apunta a su prueba de 1 contra N filas, marca `ci_gate`) o en «pendiente», que solo se achica. | Obliga a lo nuevo, no a lo modificado. No juzga si la prueba puebla las relaciones. |
| G31 | La regla de lint de `@/lib/api` cubre también `app/`, `contexts/` y el resto del frontend, como error. | Requiere aclarar el texto de la regla (abajo). |
| G11 | `component-naming-suffix` rechaza `FormModal` y `FormDrawer`; se renombran `PaymentFormDrawer` y `JournalEntryFormDrawer`. | No comprueba que el sufijo coincida con la superficie real. |
| G47 | `pytest.ini` convierte en error la advertencia de fecha sin zona horaria. | Solo ve el código que las pruebas ejecutan. Pendiente de medir cuántas fallan hoy. |

Texto propuesto para G31 / I4: «`@/lib/api` se importa solo desde módulos `api` y `hooks` de una feature
(`features/**/api.ts`, `features/**/api/*`, `features/**/hooks/*`), desde `/hooks/*` y desde `lib/*`».
`contexts/AuthContext.tsx` importa solo nombres de eventos, no el cliente: queda permitido.
Va en ADR-0190 y se copia literal en `AGENTS.md`.

## Documentación

- `GOVERNANCE.md`: G40 (entrega 1) y G43, G31, G11, G47 (entrega 2) pasan a `verificada`, con su archivo.
- `zero-n-plus-one-policy.md`: quitar que el CI está deshabilitado; describir el control real y sus límites.
- `pr-review-checklist.md`: dice «8pt grid»; G16 dice 4pt.
- `last_review` de cada documento tocado.

## Fuera de alcance (issues #575, #576 y #577)

- Cualquier usuario autenticado puede leer las sesiones de caja y sus movimientos.
- `close_session` declara `treasury.close_possession`, pero la vista no lo evalúa; hoy cierra solo quien
  abrió o un superusuario.
- `accounting/serializers.py:324-338` usa `FloatField` en cifras que parecen dinero (G45).

## Queda a criterio de quien construya

Forma de las listas, mensajes de error de los tests y nombres nuevos de los dos componentes.
