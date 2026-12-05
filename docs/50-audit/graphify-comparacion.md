# Comparación con y sin graphify (2026-12-05)

**Decisión:** el grafo pasa a ser **opcional**. La regla «consultar primero el grafo» no mostró beneficio.

## Método

- Cinco tareas de solo lectura, cada una en una sesión limpia de Claude Code (Sonnet, sin interfaz), una vez
  con grafo y regla, y otra sin grafo ni regla.
- Dos copias idénticas del repositorio. Herramientas: leer, buscar y consultar el grafo. Sin configuración
  personal, hooks, MCP ni skills.
- Las respuestas de referencia se fijaron antes de ejecutar.
- El grafo se generó justo antes: su mejor caso.

## Tareas

1. Qué se ve afectado si cambia `StandardizedModelPermissions`.
2. Qué pantallas hay que revisar si cambia `useAutoSaveForm`.
3. Dónde se decide `DOCUMENT_LOCKED` y qué apps aplican la política.
4. Cómo funciona `Idempotency-Key` y qué apps la usan.
5. Qué ocurre desde que se confirma una orden de venta hasta su asiento contable.

## Resultados

| Tarea | Llamadas con / sin | Tokens de entrada con / sin | Consulta al grafo | Respuesta |
|---|---|---|---|---|
| 1 | 9 / 10 | 135k / 146k | Intentada; bloqueada por permisos del montaje | Ambas correctas |
| 2 | 19 / 13 | 307k / 255k | No | Ambas 13 de 13 pantallas |
| 3 | 4 / 7 | 74k / 96k | No | Ambas 9 de 9 apps |
| 4 | 7 / 7 | 59k / 62k | No | Ambas 9 de 9 apps |
| 5 | 15 / 20 | 246k / 193k | Sí | Ambas correctas |
| **Total** | **54 / 57** | **822k / 752k** | 1 de 5 con éxito | |

Coste equivalente: 0,87 USD con grafo y 0,93 sin él. La diferencia cambia de signo entre tareas, así que no
hay efecto distinguible del ruido.

## Límites

- Mide el efecto de **la regla**, no la capacidad del grafo: casi nunca se llegó a consultar.
- Una ejecución por casilla y un solo agente y modelo. No dice nada de OpenCode ni de Antigravity.
- Las preguntas nombraban los símbolos, lo que favorece la búsqueda de texto.
- Las instrucciones se entregaron como texto añadido al sistema: Claude Code no carga `CLAUDE.md` ni
  `AGENTS.md` desde carpetas temporales. Una primera corrida sin esa corrección se descartó.

## Para volver a evaluarlo

Medir con el grafo obligatorio en tareas de relaciones sin símbolo conocido («cómo se conectan dos módulos»),
con varias repeticiones por casilla.
