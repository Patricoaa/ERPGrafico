# Diseño: fuente única de reglas y entrada común para agentes

Fecha: 2026-12-04. Estado: **aprobado** por el usuario el 2026-12-04.
Insumo: [inventario de reglas](../../50-audit/2026-12-04-inventario-reglas.md).

## Intención

Que un agente sepa, leyendo poco, qué es obligatorio hoy y qué es una aspiración.
Hoy las reglas se repiten en tres archivos, muchas no se comprueban y `AGENTS.md`
no menciona ninguna.

## Objetivos

1. Cada regla se escribe una sola vez, con identificador, estado y control.
2. Una entrada común para todos los agentes.
3. Un test impide que la documentación vuelva a declarar controles o rutas inexistentes.
4. Bajar la lectura de entrada de ~11 mil tokens a un máximo de ~5 mil (estimación: caracteres / 4).

## Fuera de alcance

- Crear o endurecer controles de código (etapa 3).
- Reescribir los contratos de componentes u otros documentos pesados.
- Refactorizar código para cumplir una regla.
- Reducir el tiempo de CI (etapa 4).

## Anti-objetivos

- Que el nuevo test bloquee un PR por deuda documental heredada.
- Que se pierda el porqué de una regla retirada.
- Que se sume una cuarta copia de las reglas.

## Restricciones

- Cambiar `GOVERNANCE.md` o una invariante exige un ADR (será ADR-0176).
- Los números actuales se conservan: código, tests y ADR citan "regla 9" o "invariante 12".
- Los tests nuevos corren dentro de `ci_gate` y tardan pocos segundos.
- Sin servicios ni dependencias nuevas.

## Enfoques considerados

| Enfoque | A favor | En contra |
|---|---|---|
| A. Podar lo existente | Rápido, poco riesgo | Siguen tres copias y vuelve a desalinearse |
| **B. Fuente única y entrada común** (elegido) | Ataca la causa y se puede comprobar | Más trabajo; requiere ADR |
| C. Reescribir toda la documentación | Resultado limpio | Mucho trabajo, se pierde historia, frena el desarrollo |

El usuario eligió B el 2026-12-04.

## Diseño

### Reglas

- `docs/90-governance/GOVERNANCE.md` sigue siendo la fuente única, para no romper enlaces.
- Una tabla por sección: `ID | Regla | Estado | Control`. Una línea por regla; el detalle va en el contrato enlazado.
- Estados: `verificada` o `sin-verificar`.
- `verificada` exige en `Control` la ruta de un archivo que exista (regla ESLint, test o workflow).
- Las invariantes se marcan en la misma tabla con su número actual (`I1` a `I14`). Dejan de copiarse en otros archivos. La I6 se agrega, porque hoy falta.
- Los objetivos van a `docs/90-governance/objectives.md`, con la deuda medida y la condición para promoverlos. No forman parte de la lectura de entrada.
- Las invariantes siguen siendo obligatorias aunque estén `sin-verificar`; el estado solo dice si algo las comprueba. El texto "violar = PR rechazado" se cambia para decirlo así.
- La I9 pierde la exigencia de `schema.ts`, que pasa a objetivos con la G33.
- Las reglas retiradas se anotan con su motivo en ADR-0176.

### Entrada

- `AGENTS.md` es la entrada común: invariantes en una línea cada una, forma de enrutar tareas, reglas de proceso que hoy están en `CLAUDE.md` y `docs/README.md`, definición de terminado, servidor de desarrollo y uso del grafo.
- `CLAUDE.md` importa `AGENTS.md` (`@AGENTS.md`) y agrega solo lo propio de Claude.
- `docs/README.md` queda como única tabla de enrutamiento. Antes de borrar la de `CLAUDE.md` se fusionan las rutas que solo existan allí.
- Para que las invariantes se lean sin abrir otro archivo, `AGENTS.md` repite su texto y el test exige que sea idéntico al de `GOVERNANCE.md`. Es la única repetición permitida, porque no puede desalinearse sin que CI falle.

### Historia fuera de las búsquedas

- Un `.ignore` en la raíz excluye `docs/superpowers/`, `docs/50-audit/`, `docs/99-archive/`, `audit/` y `CHANGELOG.md`.
- Un `.graphifyignore` excluye lo mismo del grafo.
- Nada se borra ni se mueve.
- Se comprueba en Claude Code y en OpenCode que la exclusión se respete. Si uno no la respeta, se documenta.

### Test (`backend/core/tests/test_rules_registry.py`, `ci_gate`)

1. Los ID no se repiten y cada estado es válido.
2. Toda regla `verificada` apunta a un archivo existente.
3. Las invariantes de `AGENTS.md` coinciden con `GOVERNANCE.md`.
4. `AGENTS.md` más `CLAUDE.md` no superan un tamaño máximo.
5. Las rutas de código citadas en los documentos vivos existen. Las que hoy no resuelven quedan en una lista heredada que solo puede disminuir.

El punto 2 comprueba que el control existe, no que cubra toda la regla. Esa revisión sigue siendo humana.

### Qué pasa con las reglas marcadas "objetivo"

| Regla | Destino |
|---|---|
| G2 `type` antes que `interface`, G28 hooks sin `error`, G37 hooks globales con 3 consumidores, G50 `BUSINESS_STATES.md` | Retirar |
| GOVERNANCE: pre-commit, mypy, detector de deriva; R: aviso por documento antiguo | Retirar |
| G55 equipo de seguridad; doble aprobación | Reescribir: revisión del dueño del repositorio |
| G7 sufijo `Type`, G10 carpetas en singular, G16 grilla (pasa a 4 pt), G22 `components/ui/`, G40 permiso por viewset | Reescribir según la práctica |
| G33 esquema en `schema.ts`, G39 selectors, G44 documentación de endpoints, G52 cobertura | `objectives.md` |
| "Las reglas rigen para todos los agentes" | Resuelta por la entrada común |

En G52, `GOVERNANCE.md` declara el mínimo que CI exige hoy.

## Entregas

Un PR por fila, en orden. Ninguna se apila sobre otra sin mergear.

| PR | Contenido | Se verifica con |
|---|---|---|
| 1 | ADR-0176, `GOVERNANCE.md` en tablas, `objectives.md`, test (puntos 1 y 2) | `pytest -m ci_gate` |
| 2 | `AGENTS.md`, `CLAUDE.md`, `docs/README.md`, test (puntos 3 y 4) | Test y una sesión nueva de cada agente |
| 3 | `.ignore`, `.graphifyignore`, test (punto 5) | Búsqueda antes y después |
| 4 | Comparación de 5 tareas con y sin graphify | Informe corto y ajuste de la regla |

## Decisiones tomadas por mí (revisar)

- La fuente es el mismo `GOVERNANCE.md` en Markdown, no un YAML aparte.
- G33 y G39 quedan como objetivos; en el inventario estaban sin decidir.
- G44 pasa a objetivos porque la documentación de endpoints está incompleta.
- El tamaño máximo de entrada se fija en el PR 2, con un margen sobre el resultado real.
- La historia se excluye de las búsquedas sin moverla.

## Queda para quien implemente

Redacción de cada regla, formato exacto del parser, lista inicial de rutas heredadas y valor del tope de tamaño.

## Adenda: secretos (pedida el 2026-12-04, va antes que la etapa 2)

- Dejar de versionar archivos de entorno y respaldos de base de datos, con un test `ci_gate` que impida que vuelvan.
- Detectar secretos en CI dentro de `Security Scan`, solo en commits nuevos y sin imprimir valores.
- Sin reescribir el historial: las credenciales anteriores se dan por comprometidas y se rotan.
- Herramienta elegida por mí: `gitleaks` en contenedor, por ser gratuita y funcionar igual en local.
- Plan: [secretos fuera del repositorio](../plans/2026-12-04-secretos-fuera-del-repo.md).
