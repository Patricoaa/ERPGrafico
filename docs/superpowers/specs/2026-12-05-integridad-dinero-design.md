# Diseño: integridad de dinero y datos — detectar y congelar

Fecha: 2026-12-05. Estado: **aprobado** el 2026-12-05.
Etapa 3 de la auditoría continua. El usuario eligió «dinero y datos» y el enfoque B + C.

## Intención

Que un asiento contable mal formado no pueda entrar sin que algo avise, antes de que haya datos reales.
Hoy `post_entry` valida el cuadre, pero no todos los caminos pasan por él y nada más lo comprueba.

## Objetivos

1. Las reglas de un asiento publicado están escritas una vez y se pueden ejecutar.
2. La suite existente avisa cuando un flujo deja un asiento que las incumple.
3. La misma comprobación se puede correr sobre una base real, en solo lectura.
4. No pueden aparecer nuevos caminos que publiquen por fuera del servicio.

## Fuera de alcance

- Cambiar cómo se publican los asientos o añadir restricciones a la base (enfoque A, después y solo donde
  esto demuestre problemas).
- Corregir las violaciones encontradas: cada una real será un issue.
- Inmutabilidad de asientos publicados: no se puede comprobar mirando el estado final.
- Totales de documentos contra la suma de sus líneas, stock y saldos de tesorería (candidatos a una segunda
  tanda de reglas).

## Anti-objetivos

- Que la deuda actual bloquee PRs no relacionados.
- Que haya tantos falsos positivos de datos de prueba que se termine desactivando.
- Que la suite se vuelva notablemente más lenta.

## Situación de partida (lectura de código, sin ejecutar)

- La mayoría de los asientos se crean directamente en el ORM; unas 10 llamadas usan el servicio.
- 19 funciones fuera de `post_entry` dejan un asiento publicado (cifra corregida al implementar: la
  primera búsqueda decía 12 porque no veía el estado escrito como texto). 9 llaman a `check_balance`.
  De las 10 restantes, 7 son flujos del producto (`contacts`: `write_off_debt`,
  `recover_written_off_debt`; `inventory`: `confirmar_documento`, `process_partner_capital`; `sales`:
  `write_off`; `tax`: `register_declaration`; `treasury`: `confirm`), 2 cargan datos de demostración y
  1 restaura el estado al reabrir un período.
- `JournalItem` no tiene restricciones en la base; los montos negativos no se rechazan.
- 34 archivos de test crean asientos o apuntes a mano.

## Enfoques considerados

| Enfoque | A favor | En contra |
|---|---|---|
| A. Impedir (punto único, restricciones, inmutabilidad) | El error no puede ocurrir | Toca muchos flujos sin saber cuáles fallan |
| **B. Detectar** (elegido) | No cambia comportamiento; usa los tests existentes | Avisa, no impide; solo ve lo ejercitado |
| **C. Congelar** (elegido junto a B) | Muy barato | No encuentra errores actuales |

## Diseño

### Reglas (`backend/accounting/integrity.py`)

Sobre los asientos que afectan saldos (publicado, cerrado y reversión):

| Regla | Condición |
|---|---|
| R1 cuadre | suma del debe = suma del haber |
| R2 líneas | al menos dos apuntes |
| R3 signo | ningún apunte con debe o haber negativo |
| R4 lado | ningún apunte con debe y haber a la vez |

Una función devuelve las violaciones (asiento, regla, montos) con un número fijo de consultas, sin N+1.
R2 a R4 son **provisionales hasta la primera medición**: si algún flujo legítimo las incumple, se ajusta
la regla antes de bloquear.

### Detección en los tests

- Al terminar cada test que usa la base, antes de deshacer la transacción, se ejecutan las reglas.
- Cubre tests de pytest y clases `TestCase` de Django. Si algún estilo queda fuera, se documenta cuál.
- Un test que necesita datos inválidos a propósito lo declara con una marca que exige un motivo.
- Los que hoy fallan quedan en una lista por identificador de test que **solo puede disminuir**.
- El mensaje de fallo dice asiento, regla y montos.

**Punto de decisión.** Primero se mide: correr la suite completa en modo informe y clasificar cada violación
en «error del producto» o «dato de prueba mal armado». Se entrega esa lista al usuario antes de activar el
bloqueo. Si domina el segundo grupo, se corrigen los datos de prueba o se acota qué asientos se revisan.

### Auditoría sobre datos reales

`audit_document_integrity` gana una sección contable que usa las mismas reglas, en solo lectura y respetando
`--strict`.

### Congelar (`ci_gate`)

Un test lista las funciones, fuera del servicio de asientos, que dejan un asiento publicado. La lista actual
queda como línea base y solo puede disminuir. Se detecta analizando la estructura del código: no ve un estado guardado en una variable,
`bulk_update` ni SQL directo, y eso se dice en el propio test.

## Entregas

Un PR por fila, cada uno sobre `master` ya integrado.

| PR | Contenido | Se verifica con |
|---|---|---|
| 1 | Test que congela los caminos de publicación | `pytest -m ci_gate`; falla si se agrega un camino de prueba |
| 2 | Reglas, sus tests y la sección en el comando de auditoría | Tests con asientos válidos e inválidos |
| 3 | Detección en la suite, informe de medición y línea base | Un asiento descuadrado de prueba hace fallar su test |

## Cómo sabremos que sirvió

- Existe una lista concreta de violaciones reales, o evidencia de que en lo probado no las hay.
- Un cambio que publique un asiento descuadrado en un flujo con test falla en CI.
- La suite no tarda más de un 5 % adicional.

## Decisiones tomadas por mí (revisar)

- Las cuatro reglas iniciales; totales de documentos quedan para después.
- La inmutabilidad sale de B (en la conversación la había incluido): no es comprobable así.
- Se extiende el comando de auditoría existente en vez de crear otro.
- El test que congela va primero por ser el más barato.
- Este diseño no cambia reglas de `GOVERNANCE.md`; si al final se agrega una, irá con su ADR.

## Queda para quien implemente

El gancho exacto de pytest, el formato de la línea base y el nombre de la marca.
