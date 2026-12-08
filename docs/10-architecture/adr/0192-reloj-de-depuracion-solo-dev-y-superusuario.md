---
id: 0192
title: El reloj de depuración queda cerrado a desarrollo, superusuario y build de pruebas
status: Accepted
date: 2026-12-08
author: core-team
---

# 0192 — El reloj de depuración queda cerrado a desarrollo, superusuario y build de pruebas

Enmienda ADR-0139 D4. Relacionado: ADR-0167 (flags de build del frontend).

## Contexto

ADR-0139 D4 ya exigía `DEBUG=True` + `DEBUG_CLOCK_ENABLED=1` y `is_superuser` para el reloj de
depuración. En la práctica quedaban tres huecos:

- un usuario autenticado sin superusuario recibía 403, lo que revelaba que la herramienta existía;
- el flag se leía de `os.environ` en varios puntos, sin un único valor de settings ni una guardia de
  arranque para el caso `DEBUG=False`;
- el bundle de producción incluía la vista y dependía solo del flag del servidor para ocultarla.

## Decisión

1. `DEBUG_CLOCK_ENABLED` pasa a ser un setting (`config.settings`) y `core.debug_clock.is_enabled()`
   exige `settings.DEBUG and settings.DEBUG_CLOCK_ENABLED`. El leeway de JWT y el middleware leen el
   mismo valor.
2. El endpoint `/api/core/debug/clock/` responde **404** cuando está deshabilitado **o** cuando el
   usuario autenticado no es superusuario. Los anónimos conservan el 401/403 del flujo de
   autenticación para no romper el refresco de sesión del frontend.
3. Un system check (`core.E001`) falla el arranque si `DEBUG_CLOCK_ENABLED=True` con `DEBUG=False`.
4. El frontend añade una tercera llave de build, `NEXT_PUBLIC_DEBUG_TOOLS`: en desarrollo/pruebas
   queda activa por `NODE_ENV`; en un build de producción queda apagada salvo que se pase
   `NEXT_PUBLIC_DEBUG_TOOLS=true` en el build. La vista exige las tres llaves (build, `debug_tools`
   del servidor y `is_superuser`).
5. `debug_tools` sigue informándose a cualquier usuario autenticado en `/api/core/server-time/`. No
   cambia el acceso: el backend sigue siendo la autoridad. Filtrarlo obligaría a cambiar el polling
   del banner y `/api/core/status/` ya expone `environment`.

## Consecuencias

- En producción (`DEBUG=False`) el endpoint es indistinguible de una ruta inexistente, incluso para
  superusuarios, y el flag de build mantiene la UI fuera del bundle.
- Un `DEBUG_CLOCK_ENABLED=1` olvidado con `DEBUG=False` ya no pasa desapercibido: `manage.py check`
  falla con `core.E001`.
- `NEXT_PUBLIC_DEBUG_TOOLS` se inlinea en el build: cambiarlo exige reconstruir, no reiniciar.
- La tercera llave es defensa en profundidad, no una frontera de seguridad; el backend rechaza igual
  aunque alguien modifique el bundle.
- Los tests de `core/tests/test_debug_clock.py` cubren deshabilitado, `DEBUG=False`, no-superusuario,
  anónimo, auditoría y los flags de `/server-time/`.

## Alternativas descartadas

- **Mantener 403 para no-superusuarios:** revela la existencia de la herramienta sin aportar nada.
- **Registrar la URL condicionalmente:** el 404 por permiso ya cumple y no obliga a limpiar la caché
  de URLs en los tests.
- **Gating solo por `NODE_ENV` en el frontend:** impide habilitar la herramienta en un build de
  pruebas que corra en modo producción.
- **Filtrar `debug_tools` por superusuario ahora:** retrasa el banner para usuarios normales sin
  ocultar realmente el entorno, que ya aparece en `/api/core/status/`.
