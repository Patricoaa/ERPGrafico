# Integraciones: API keys en Configuración Global

Fecha: 2026-12-08 · Estado: propuesto · Maqueta: [2026-12-08-integraciones-api-keys-maqueta.html](2026-12-08-integraciones-api-keys-maqueta.html)

## Intención

La configuración de las API externas está repartida: SimpleAPI en Contabilidad (como «RCV / SII»),
TUU en Tesorería (como «Terminal de Cobro») y la key de TUU dentro del drawer del proveedor.
Debe quedar en un solo lugar: **Configuración Global → Integraciones**, con nombres que digan qué
servicio es.

Hoy, además, la interfaz no permite crear un proveedor TUU: el drawer no tiene selector de tipo y
todo proveedor nuevo queda `MANUAL`, así que el campo de API key nunca aparece.

## Objetivos

- Sección «Integraciones» en Configuración Global con dos entradas: **SimpleAPI** y **TUU**.
- En TUU: asociar, reemplazar y quitar la API key de un proveedor de terminal de cobro.
- Aviso cuando no hay ningún proveedor configurado.
- El drawer del proveedor deja de pedir la API key.

## No objetivos

- No cambia cómo se guarda ni se cifra ninguna key, ni la sincronización TUU, ni la importación RCV.
- No se mueven las «Tasas IVA» ni el bloque «Cuadre»: quedan en Contabilidad.
- No se agregan proveedores nuevos ni un marco genérico de integraciones.
- No cambian los permisos.

**Sería un fracaso** que una key ya configurada deje de sincronizar, que un enlace antiguo lleve a
una pantalla vacía, o que la misma configuración quede editable en dos lugares.

## Enfoques considerados

| Enfoque | Ventaja | Costo |
|---|---|---|
| **A. La key sigue en el proveedor** (elegido) | Sin migración de datos; sincronización intacta | SimpleAPI y TUU siguen modeladas distinto |
| B. Tabla propia de credenciales vinculada al proveedor | Modelo parejo; permitiría varias keys | Tabla nueva, mover keys cifradas, tocar la sincronización |

Se eligió A, incluyendo «Quitar». B solo se justificaría con varias keys por proveedor o más
integraciones pronto.

## Diseño

### Dónde vive

- Grupo «Integraciones» en el riel del modal de Configuración Global, después de «Workflow».
- Rutas `/settings/integrations/simpleapi` y `/settings/integrations/tuu`, con la misma vista, en las
  pestañas de `/settings` y en su grilla, como ya hacen Empresa y Workflow.

### SimpleAPI

Contiene lo que hoy muestra «RCV / SII» menos el Cuadre: credenciales SII, importación automática y
API keys de SimpleAPI. Mismo comportamiento y permisos.

### Cuadre (Contabilidad)

Los dos campos (`fiscal_match_start_date`, `terminal_match_window_minutes`) pasan a una sección
propia «Cuadre» en la configuración de Contabilidad, con su autoguardado. Contabilidad queda con
«Tasas IVA» y «Cuadre».

### TUU

1. **Aviso** (uno de los dos, o ninguno):
   - No hay proveedores de terminal activos: enlace a Proveedores para crear uno.
   - Hay proveedores, pero ninguno TUU con key: invita a asociar una.
2. **API keys**: lista de los proveedores TUU activos, con estado «Configurada» o «Sin API key».
   - «Asociar API key»: se elige un proveedor activo sin key, de tipo `MANUAL` o `TUU`, y se pega la
     key. Guarda con `PATCH` del proveedor (`provider_type: "TUU"`, `api_key`).
   - «Reemplazar»: `PATCH` con `api_key`.
   - «Quitar»: con confirmación.
   - El rechazo por key repetida se muestra en el campo.
3. **Sincronización automática**: el panel actual, sin cambios de campos.

La sección de API keys explica el modelo: «Una API key por cuenta TUU; sirve para todos sus
terminales.» La key es del proveedor (la cuenta o comercio TUU); cada terminal se identifica por su
número de serie y no guarda credenciales.

### Quitar (único cambio de backend)

Acción nueva sobre el proveedor que borra la key cifrada. Exige
`treasury.change_paymentterminalprovider`, declarado en `action_permissions`.

**Cambio respecto de lo conversado:** el proveedor **sigue siendo TUU**; no vuelve a `MANUAL`. La
sincronización ya exige key, así que se detiene igual, y los filtros por proveedor de Ventas e
Importaciones (que listan solo los TUU) conservan su historial. Una ejecución ya encolada falla con
el error que hoy corresponda a una key ausente.

### Lo que se retira o redirige

- Drawer del proveedor: sin campo de API key. Editar un proveedor no altera su tipo ni su key.
- Modal «Configuración de Tesorería» y su botón en el encabezado: se retiran (quedaría vacío).
- `/treasury/settings`, `/treasury/settings/terminal-cobro` y `/accounting/settings/rcv` se eliminan sin
  redirección (decisión del propietario, 2026-12-08; antes se había previsto redirigirlas).
- «Ir a la configuración» del Cuadre → la sección Cuadre de Contabilidad.
- Textos «Contabilidad → Configuración → RCV / SII» → «Configuración Global → Integraciones → SimpleAPI».

## Decisiones mías (revisar)

- Rutas además del modal: dan destino a los enlaces antiguos sin inventar parámetros nuevos.
- El drawer de un proveedor TUU muestra una línea: «La API key se administra en Configuración Global
  → Integraciones → TUU», con enlace.
- Los proveedores de otro tipo (Transbank, etc., solo creables por admin) no se ofrecen para asociar,
  para no cambiarles el tipo.
- Seguir un enlace desde el modal de Configuración Global lo cierra.

## Acceso (decidido tras la revisión final)

Desde el menú, Integraciones solo está al alcance de quien tiene `core.change_companysettings`. Los
roles contables y de tesorería pierden el acceso por menú; los permisos del backend no cambian
(ADR-0198).

## Restricciones

- Invariantes del repo (barrels, tokens semánticos, `react-hook-form` + Zod, hooks para datos).
- Paneles singleton con autoguardado y estado visible tanto en el modal como en la ruta.
- Cambia la API pública: **ADR-0198** (o el siguiente libre).
- La key es de solo escritura: nunca se precarga ni se devuelve.

## Verificación

- Backend: la acción borra la key, conserva el tipo, exige el permiso y el proveedor deja de ser
  elegible para sincronizar.
- Frontend: avisos en sus tres estados; asociar, reemplazar y quitar; drawer sin key; Cuadre guarda
  solo sus campos; redirecciones.
- `npm run type-check`, `npm run lint`, tests afectados.
- Revisión en navegador de ambas superficies.

## Queda para quien construya

Reparto de componentes y hooks, forma del formulario de asociar (modal como el de SimpleAPI),
ruta exacta de la acción de quitar y el reparto en PRs.
