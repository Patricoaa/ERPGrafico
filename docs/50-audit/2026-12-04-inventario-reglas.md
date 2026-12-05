# Inventario de reglas — etapa 1 (2026-12-04)

Alcance: `CLAUDE.md`, `AGENTS.md`, `docs/90-governance/GOVERNANCE.md`, `docs/README.md`.
Base: rama `chore/adr-0172-retira-componentes-sin-uso` (48ac38b72).

## Estados
- **V** verificada: un control que bloquea el merge cubre la regla (puede tener excepciones registradas).
- **S** vigente sin verificar: sin control, control que solo avisa o que cubre una parte, o cumplimiento no medido.
- **O** objetivo: el código o el proceso la contradicen de forma amplia, o el control declarado no existe.

La clasificación es una propuesta. Las cifras marcadas con ~ salen de búsquedas por patrón y son indicios.
No ejecuté tests, `tsc` ni build; "V" significa que el control existe en CI o lint, no que audité su cobertura caso por caso.

Dónde: G = número en GOVERNANCE, I = invariante (CLAUDE.md y docs/README.md), C = CLAUDE.md, R = docs/README.md, A = AGENTS.md.

## Tipos y nombres
| Dónde | Regla | Control | Evidencia | Estado | Acción propuesta |
|---|---|---|---|---|---|
| G1 I1 | Cero `any` | ESLint error en la mayoría de features; warn en inventory, contacts, orders y fuera de features | 1 warning | S | Subir a error (barato) |
| G2 | Preferir `type` a `interface` | Ninguno | 1.886 interface, 546 type | O | Retirar |
| G3 | `@ts-ignore` solo con comentario y ADR | `ban-ts-comment` del preset | 0 sin comentario; la parte del ADR no se verifica | V | Quitar la exigencia de ADR |
| G4 | Sin `!` salvo en tests | ESLint warn | 16 warnings | S | Ratchet |
| G5 | Componentes en PascalCase | Ninguno | No medido | S | Mantener |
| G6 | Hooks `useX` | Ninguno específico | No medido | S | Mantener |
| G7 | Tipos sin prefijo `I` ni sufijo `Type` | Ninguno | ~38 con sufijo Type, 1 con I | O | Relajar el sufijo |
| G8 | Constantes en UPPER_SNAKE | Ninguno | No medido | S | Retirar o dejar como guía |
| G9 | Archivo igual al símbolo exportado | Ninguno | No medido | S | Guía |
| G10 | Carpetas de feature en singular | Ninguno | contacts, users, orders, notes…; conviven `finance` y `finances` | O | Reescribir |
| G11 I11 | Sufijo según superficie | ESLint warn | 26 warnings | S | Ratchet |

## Sistema visual
| Dónde | Regla | Control | Evidencia | Estado | Acción propuesta |
|---|---|---|---|---|---|
| G12 I2 | Solo tokens de color semánticos | ESLint error y test de contrato | 0 errores | V | Mantener |
| G13 | Colores primarios fijos; cambiarlos exige ADR | Test de color; el ADR no se verifica | No medido | S | Mover al contrato de color |
| G14 | Onest y JetBrains Mono; sin `font-heading` | Test de tipografía (alcance no revisado) | 0 `font-heading` | S | Confirmar cobertura |
| G15 | Reglas de radio | Parcial (`drawer/no-rounded`) | 1 `rounded-xl`; 175 `rounded-full` sin contrastar con la lista permitida | S | Mover al contrato de geometría |
| G16 | Grilla de 8 pt | Ninguno | ~46% de las utilidades de espaciado usan 4, 12, 20 px u otros | O | Reescribir como grilla de 4 pt |
| G17 | Altura interactiva mínima | Guardas CSS y test de densidad | Cobertura no revisada | S | Mover al contrato de densidad |
| G18 | Tema solo en `globals.css` | Parcial | No medido | S | Mantener |

## Componentes y presentación de entidades
| Dónde | Regla | Control | Evidencia | Estado | Acción propuesta |
|---|---|---|---|---|---|
| G19 I7 | Solo `StatusBadge` para estados | ESLint warn | 3 warnings | S | Corregir y subir a error |
| G20 I8 | Compartidos manejan loading, empty, error | Ninguno general | No medido | S | Guía |
| G21 | Compartidos con tabla de props documentada | Ninguno | No medido | S | Retirar o generar |
| G22 | No modificar `components/ui/` | Ninguno | 23 commits lo tocaron en 90 días | O | Reescribir: cuándo sí se puede |
| G23 | Promover a compartido con 3 consumidores | Ninguno | No medido | S | Guía |
| G24 I13 | Colecciones declaradas con `defineEntity` | ESLint error y test de contrato | 0 errores | V | Mantener |
| G25 I13 | Sin escapes opacos | ESLint y test de contrato | 1 excepción registrada, con ratchet | V | Mantener (modelo a imitar) |
| G26 I13 | Sistema legado retirado | ESLint prohíbe los nombres | Solo quedan en comentarios | V | Reducir a una línea |
| I6 | Compartidos solo por barrel | ESLint error | 0 errores | V | Agregar a GOVERNANCE |

## Hooks, formularios y límites
| Dónde | Regla | Control | Evidencia | Estado | Acción propuesta |
|---|---|---|---|---|---|
| G27 | Hooks devuelven nombres de dominio, no `data` | Ninguno | ~19 retornos con `data` | S | Guía |
| G28 | Hooks no exponen `error` | Ninguno | ~122 retornos en 79 archivos lo exponen | O | Retirar o reescribir |
| G29 | Nombres de flags de carga | Ninguno | No medido | S | Guía |
| G30 I5 | Sin `useQuery`/`useMutation` en componentes | ESLint error (`app/` no cubierto, 0 casos) | 0 errores | V | Cubrir `app/` |
| G31 I4 | `@/lib/api` solo en api y hooks | ESLint warn | 1 warning; 7 archivos fuera de las zonas listadas, algunos discutibles | S | Definir zonas y subir a error |
| G32 I9 | react-hook-form + zodResolver | ESLint warn | 1 de 70 archivos con `useForm` sin resolver | S | Subir a error |
| G33 I9 | Esquema en `schema.ts` propio | Ninguno | 33 componentes con `z.object` inline | O | Decidir: exigir o permitir |
| G34 | Zod refleja el serializer | Ninguno | No medido | S | Candidata a control futuro |
| G35 I3 | Sin imports internos entre features | ESLint error y test | 0 errores | V | Mantener |
| G36 | `app/` solo importa barrels | ESLint boundaries error | 0 errores | V | Mantener |
| G37 | Hooks globales con 3 features consumidoras | Ninguno | ~20 de 35 tienen menos | O | Retirar |

## Backend y contratos
| Dónde | Regla | Control | Evidencia | Estado | Acción propuesta |
|---|---|---|---|---|---|
| G38 I10 | Vistas de 20 líneas | Test `ci_gate` | 2 excepciones registradas | V | Mantener |
| G39 | Lecturas complejas en selectors | Ninguno | ~20 de 58 `get_queryset` con ORM inline | O | Ratchet o reescribir |
| G40 | Permiso declarado en cada viewset | Ninguno; hay permiso por defecto global | ~68 de 95 no lo declaran | O | Reescribir: el defecto basta, justificar excepciones |
| G41 | Escrituras múltiples en `atomic` | Ninguno general | No medido | S | Prioridad: dinero y stock |
| G42 | Más de 300 ms va a Celery | Ninguno | No medido | S | Guía hasta tener producción |
| G43 I14 | Cero N+1 | Tests `ci_gate`, sobre los endpoints que cubren | Cobertura no medida | S | Medir endpoints sin test |
| G44 | Todo endpoint documentado | Ninguno | ~10 de 88 recursos no aparecen en `api-contracts.md` | S | Generar desde el código |
| G45 | Dinero en `DecimalField`, sin `_cents` | Ninguno específico | 0 `FloatField`, 0 `_cents` | S | Control barato |
| G46 | PK entera | Ninguno | 0 PK UUID | S | Control barato |
| G47 | Formato de fechas | ESLint en frontend; backend sin control | 0 `datetime.now()` | S | Activar regla de fechas en Ruff |
| G48 | Cambio incompatible exige ADR | Ninguno | No medido | S | Revisión humana |
| G49 | Estados definidos en `state-map.md` | Ninguno general | No medido | S | Candidata a control |
| G50 | No referenciar `BUSINESS_STATES.md` | Ninguno | El archivo ya no se usa | O | Retirar |
| G51 | Transición inválida devuelve 409 | Ninguno | 10 usos de 409 frente a 181 de 400; no concluyente | S | Investigar |

## Tests y seguridad
| Dónde | Regla | Control | Evidencia | Estado | Acción propuesta |
|---|---|---|---|---|---|
| G52 | Umbrales de cobertura | Solo frontend, 22% / 14% | `testing.md` fija objetivos de 70% o más | O | Declarar el mínimo real; objetivo aparte |
| G53 | Sin `skip` permanente | Ninguno | 11 en backend, 2 en frontend; antigüedad no revisada | S | Ratchet |
| G54 | Tests junto al código | Ninguno | No medido | S | Guía |
| G55 | Equipo de seguridad revisa auth y uploads | Ninguno | No hay equipo ni CODEOWNERS | O | Retirar o cambiar por revisión tuya |
| G56 | No registrar secretos ni PII | Parcial (Bandit, requerido desde el 2026-12-04) | No medido | S | Mantener |

## Proceso y metarreglas
| Dónde | Regla | Control | Evidencia | Estado | Acción propuesta |
|---|---|---|---|---|---|
| GOVERNANCE | Cambiarla exige ADR y dos aprobaciones | Ruleset exige 0 aprobaciones | Un solo revisor posible | O | Reescribir |
| GOVERNANCE | Hook pre-commit | Ninguno | No hay configuración versionada | O | Retirar o crear |
| GOVERNANCE | mypy | Se instala en CI y no se ejecuta | — | O | Retirar |
| GOVERNANCE | Gates de CI | `pipeline.yml` y ruleset | `Security Scan` requerido desde el 2026-12-04 | V | Mantener |
| GOVERNANCE | Detector de deriva backend-frontend | No encontré uno general | Existe un test de acciones | O | Reescribir |
| GOVERNANCE | Verificador de enlaces en docs | `test_docs_links.py` | Solo enlaces entre documentos | V | Ampliar a rutas de código |
| I12 | Cambiar contrato o API exige ADR | Ninguno | No medido | S | Aviso en PR |
| R | Leer playbook y precondiciones; parar si no hay | Ninguno (conducta) | — | S | Guía |
| R | Todo doc con status, owner, last_review | Ninguno | 17 documentos vivos sin `status` (conteo de la fase previa, incluye 2 sin frontmatter) | S | Control barato |
| R | Doc de más de 6 meses genera aviso en CI | No encontré el control | — | O | Crear o retirar |
| C | `type-check` y `lint` sin errores | CI Frontend | — | V | Mantener |
| C | Correr tests afectados | CI corre la suite | — | V | Mantener |
| C | Pre-flight: árbol de decisión y `globals.css` | Ninguno (conducta) | — | S | Limitar a tareas de UI |
| C A | Confirmar Mutagen antes de usar el server | Ninguno (conducta) | — | S | Una sola fuente |
| A | Consultar el grafo antes de buscar | Ninguno | No existe en worktrees; falta el archivo de vocabulario | S | Acotar a impacto y relaciones |
| A | `graphify update` tras modificar | Ninguno | Grafo 7 commits atrás | S | Automatizar o retirar |
| C | Las reglas rigen para todos los agentes | Ninguno | `AGENTS.md` no enlaza las reglas | O | Entrada común |

## Contradicciones entre los propios documentos
1. `docs/README.md` dice que GOVERNANCE es la fuente autoritativa de las invariantes, pero GOVERNANCE no contiene la I6 (barrel de compartidos) y la I12 solo aparece de forma parcial.
2. GOVERNANCE tiene dos fechas de `last_review` distintas (2026-11-06 y 2026-06-25).
3. La invariante 14 está en inglés en `CLAUDE.md` y en español en `docs/README.md`: la sincronía es manual.
4. `CLAUDE.md` y `AGENTS.md` dan instrucciones distintas de entrada (documentación por capas frente a grafo).
