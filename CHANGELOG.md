# Changelog

All notable changes to this project will be documented in this file. See [standard-version](https://github.com/conventional-changelog/standard-version) for commit guidelines.

### [0.4.445](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.444...v0.4.445) (2026-12-30)


### ✨ Features

* **pos:** descuento global como línea y guardado en el botón del borrador ([9d5bf2b](https://github.com/Patricoaa/ERPGrafico/commit/9d5bf2ba523c11e399c610bbaf95de79681685fa))

### [0.4.444](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.443...v0.4.444) (2026-12-30)


### ✨ Features

* **pos:** carrito accesible, con los avisos en la línea (ADR-0273) ([cef2b5f](https://github.com/Patricoaa/ERPGrafico/commit/cef2b5f4453fd508a8fde2618579b6d7ff0679fe))

### [0.4.443](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.442...v0.4.443) (2026-12-30)


### ⚡ Performance

* **contactos,caja:** fichas sin consultas por fila y barrido del CI ampliado ([ec0ae4e](https://github.com/Patricoaa/ERPGrafico/commit/ec0ae4ef292be76c0bbb5e1bc4f69a02a71581e4))


### 💅 Styling

* **contactos:** líneas nuevas dentro de 100 caracteres ([0fb7854](https://github.com/Patricoaa/ERPGrafico/commit/0fb78540e11b98e8bfbb47ea2686d3b42fe0fea3))

### [0.4.442](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.441...v0.4.442) (2026-12-30)


### ⚙️ Refactors

* **core:** un solo criterio para fechas civiles e instantes (ADR-0272) ([43455dc](https://github.com/Patricoaa/ERPGrafico/commit/43455dc9ba1074c34b908a8a509f343b19f583fc))


### 💅 Styling

* **core:** formato de Ruff ([45a7687](https://github.com/Patricoaa/ERPGrafico/commit/45a7687382aafd1a7ff53e57bb918ce647b4f1f0))


### 📚 Documentation

* **adr:** aprobar ADR-0272 ([19cc4e4](https://github.com/Patricoaa/ERPGrafico/commit/19cc4e4fc257285308ce1a6edc153ae050bfc1e9))

### [0.4.441](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.440...v0.4.441) (2026-12-30)


### 💅 Styling

* **core:** formato de Ruff ([eee6b09](https://github.com/Patricoaa/ERPGrafico/commit/eee6b09fb73bb8dda1c7b821b995adf1573c8670))


### 🐛 Bug Fixes

* **core:** server_time mantiene el datetime en UTC (G47) ([2d12840](https://github.com/Patricoaa/ERPGrafico/commit/2d128401b12ededfa8d2db0cd0e1885063feb813))
* **core:** usar el día de Chile, no el de UTC, al fechar documentos ([f486352](https://github.com/Patricoaa/ERPGrafico/commit/f48635251352af4145354a933c855d57fea33dac))
* **ui:** los atajos del calendario entregan el día sin hora ([ca8cf22](https://github.com/Patricoaa/ERPGrafico/commit/ca8cf22e433e562ea201379562137ea7ad223b5c))

### [0.4.440](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.439...v0.4.440) (2026-12-30)


### 🚀 Maintenance

* bajar la complejidad registrada del asistente de cobro ([#995](https://github.com/Patricoaa/ERPGrafico/issues/995)) ([d0019f5](https://github.com/Patricoaa/ERPGrafico/commit/d0019f52464b3890483b8dc56349aba613b7f5ba))


### ⚙️ Refactors

* **compras:** reunir el estado del asistente de compra y respetar la bodega de la orden ([#995](https://github.com/Patricoaa/ERPGrafico/issues/995)) ([1096f94](https://github.com/Patricoaa/ERPGrafico/commit/1096f944e0bd3dea35d9e988e25ad2565ebae576))
* **ventas:** reunir el estado del asistente de cobro ([#995](https://github.com/Patricoaa/ERPGrafico/issues/995)) ([105f54b](https://github.com/Patricoaa/ERPGrafico/commit/105f54b25a82736a9350fa828e06751b152989b6))

### [0.4.439](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.438...v0.4.439) (2026-12-30)


### 🐛 Bug Fixes

* **ventas:** no despachar más de lo pedido ([#1016](https://github.com/Patricoaa/ERPGrafico/issues/1016)) ([8fe74bb](https://github.com/Patricoaa/ERPGrafico/commit/8fe74bbcf16171346e8316eef374512e2a2e5081))


### 🧪 Testing

* **pos:** fijar cómo se crea o reutiliza el pedido del checkout ([#994](https://github.com/Patricoaa/ERPGrafico/issues/994)) ([752db50](https://github.com/Patricoaa/ERPGrafico/commit/752db5051440087ca486444a73384bd4ddad3b87))


### ⚙️ Refactors

* **pos:** separar el pedido del checkout ([#994](https://github.com/Patricoaa/ERPGrafico/issues/994)) ([7033830](https://github.com/Patricoaa/ERPGrafico/commit/70338309034fe58adeea1022ecca550985393672))
* **ventas:** calcular paso, cliente y fecha del asistente de cobro en vez de copiarlos ([#995](https://github.com/Patricoaa/ERPGrafico/issues/995)) ([ae2622a](https://github.com/Patricoaa/ERPGrafico/commit/ae2622aae8ef8feb23d6ced6c1f6a9a41c118f69))

### [0.4.438](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.437...v0.4.438) (2026-12-30)


### 🐛 Bug Fixes

* **ventas:** conservar la aprobación de crédito si el cobro falla por otra causa ([#995](https://github.com/Patricoaa/ERPGrafico/issues/995)) ([880e666](https://github.com/Patricoaa/ERPGrafico/commit/880e666c694fbe037fa9fc611a2f33acfbc083c7))

### [0.4.437](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.436...v0.4.437) (2026-12-30)


### 🧪 Testing

* **ventas:** fijar el comportamiento del asistente de cobro ([#995](https://github.com/Patricoaa/ERPGrafico/issues/995)) ([3bdfe86](https://github.com/Patricoaa/ERPGrafico/commit/3bdfe8677e984cde607ac82deb8b5c2ae30a0def))

### [0.4.436](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.435...v0.4.436) (2026-12-30)

### [0.4.435](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.434...v0.4.435) (2026-12-30)


### ⚙️ Refactors

* **socios:** unir lo repetido de los asistentes de aporte y retiro ([#996](https://github.com/Patricoaa/ERPGrafico/issues/996)) ([baaca2f](https://github.com/Patricoaa/ERPGrafico/commit/baaca2ff1236cc6fbd10ce02bcba885378c7c227))


### 🐛 Bug Fixes

* **ventas:** el despacho parcial entrega la línea elegida ([#1014](https://github.com/Patricoaa/ERPGrafico/issues/1014)) ([e82d909](https://github.com/Patricoaa/ERPGrafico/commit/e82d9090bc5e1a6c4343cc49f793f3f890263f60))

### [0.4.434](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.433...v0.4.434) (2026-12-30)


### 🧪 Testing

* **pos:** fijar cómo se entrega la venta en el checkout ([#994](https://github.com/Patricoaa/ERPGrafico/issues/994)) ([45e9672](https://github.com/Patricoaa/ERPGrafico/commit/45e9672c3e2565e18b7d34ed1bc17f3a7f9c4f64))


### ⚙️ Refactors

* **pos:** separar la entrega del checkout ([#994](https://github.com/Patricoaa/ERPGrafico/issues/994)) ([bd96968](https://github.com/Patricoaa/ERPGrafico/commit/bd96968f82162d02a6646824351b7d41c329eedb))

### [0.4.433](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.432...v0.4.433) (2026-12-30)


### ⚙️ Refactors

* **frontend:** quitar tipos del POS y pantallas de error repetidos ([#996](https://github.com/Patricoaa/ERPGrafico/issues/996)) ([5e3d24c](https://github.com/Patricoaa/ERPGrafico/commit/5e3d24c62513027b49988a0d7a259dd114f23ae5))

### [0.4.432](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.431...v0.4.432) (2026-12-30)

### [0.4.431](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.430...v0.4.431) (2026-12-29)


### 🧪 Testing

* **pos:** fijar cómo se valida y aprueba el crédito del checkout ([#994](https://github.com/Patricoaa/ERPGrafico/issues/994)) ([c75ac91](https://github.com/Patricoaa/ERPGrafico/commit/c75ac91d3eecc67ef243e06acfa5c87372dba041))


### ⚙️ Refactors

* **pos:** separar la autorización de crédito del checkout ([#994](https://github.com/Patricoaa/ERPGrafico/issues/994)) ([5ab5c25](https://github.com/Patricoaa/ERPGrafico/commit/5ab5c253f7cc974a85568101cd81230e2f91eb56))

### [0.4.430](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.429...v0.4.430) (2026-12-29)


### 🐛 Bug Fixes

* **compras:** registrar boletas cuyo IVA redondea distinto por producto ([625b9d0](https://github.com/Patricoaa/ERPGrafico/commit/625b9d0f46554591b2389a8f4454b39a02ad0302))

### [0.4.429](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.428...v0.4.429) (2026-12-29)


### ⚙️ Refactors

* **billing:** una sola fuente de asientos por tipo de documento ([848f832](https://github.com/Patricoaa/ERPGrafico/commit/848f83215d6557d678a3486ec313268fb202bb4f)), closes [#993](https://github.com/Patricoaa/ERPGrafico/issues/993)

### [0.4.428](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.427...v0.4.428) (2026-12-29)


### 🧪 Testing

* **pos:** fijar cómo se registra el cobro del checkout ([#994](https://github.com/Patricoaa/ERPGrafico/issues/994)) ([da2d69b](https://github.com/Patricoaa/ERPGrafico/commit/da2d69bf4f5b191aacad30d106985925699dd609))


### ⚙️ Refactors

* **pos:** registrar el pago único y la lista de pagos con el mismo código ([#994](https://github.com/Patricoaa/ERPGrafico/issues/994)) ([fd9cb0a](https://github.com/Patricoaa/ERPGrafico/commit/fd9cb0aeb6888fef8f605364f3e6e8f7b74f3c49))

### [0.4.427](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.426...v0.4.427) (2026-12-29)


### 📚 Documentation

* **adr:** aceptar ADR-0269 ([239f6f7](https://github.com/Patricoaa/ERPGrafico/commit/239f6f751b674eaf5233e1871c05bbea2224359a))

### [0.4.426](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.425...v0.4.426) (2026-12-29)


### ⚙️ Refactors

* **notas:** retirar la ruta antigua de notas de crédito y débito ([#992](https://github.com/Patricoaa/ERPGrafico/issues/992)) ([afd2029](https://github.com/Patricoaa/ERPGrafico/commit/afd20296d0a10ec42cb99e76124cb9f6d1715758))

### [0.4.425](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.424...v0.4.425) (2026-12-29)


### ✨ Features

* **produccion:** mostrar qué afecta anular una OT antes de confirmar ([36052b4](https://github.com/Patricoaa/ERPGrafico/commit/36052b4ad6235be5b56605a1599197c40b7e201c)), closes [#999](https://github.com/Patricoaa/ERPGrafico/issues/999)


### 🐛 Bug Fixes

* **ventas:** la devolución revierte el costo con las cuentas del despacho ([#1002](https://github.com/Patricoaa/ERPGrafico/issues/1002)) ([12dc3f5](https://github.com/Patricoaa/ERPGrafico/commit/12dc3f5eb9e8d74a534d4647c5bf9f01da4eff7b))


### 🧪 Testing

* **core:** mensaje nuevo al bloquear la anulación por etapa ([dd2bd03](https://github.com/Patricoaa/ERPGrafico/commit/dd2bd03a0b70dbd2593a2a3928f808976321d09d))


### 💅 Styling

* **core:** formato del test de anulación ([fc826bd](https://github.com/Patricoaa/ERPGrafico/commit/fc826bd3eba8bd88fb61104e0d03595f5915fc25))
* **ventas:** acortar líneas para el control de Ruff ([7daae84](https://github.com/Patricoaa/ERPGrafico/commit/7daae843c7358d2c652e9a7ee13ca645f8e0a42e))

### [0.4.424](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.423...v0.4.424) (2026-12-29)


### 🚀 Maintenance

* retirar rutas de API, componentes y hooks sin uso ([#989](https://github.com/Patricoaa/ERPGrafico/issues/989)) ([5d235bf](https://github.com/Patricoaa/ERPGrafico/commit/5d235bfec5222898e53599070d24470755ea5bf4))


### 📚 Documentation

* **adr:** aceptar ADR-0266 y ADR-0268 ([0626a7d](https://github.com/Patricoaa/ERPGrafico/commit/0626a7d2bb9bdec4368e395a70ef8e716cef818f))

### [0.4.423](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.422...v0.4.423) (2026-12-29)


### 🐛 Bug Fixes

* **billing:** facturar entregas hechas en otra unidad ([#989](https://github.com/Patricoaa/ERPGrafico/issues/989)) ([e0dc28d](https://github.com/Patricoaa/ERPGrafico/commit/e0dc28d8fb2ef082501a578f591eef18e34eca65))

### [0.4.422](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.421...v0.4.422) (2026-12-29)


### 🐛 Bug Fixes

* **socios:** registrar aportes y retiros en bienes ([#985](https://github.com/Patricoaa/ERPGrafico/issues/985)) ([d115331](https://github.com/Patricoaa/ERPGrafico/commit/d115331b04da6bf794fdb4d55752b51b4c3b90ea))

### [0.4.421](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.420...v0.4.421) (2026-12-29)


### 🚀 Maintenance

* **frontend:** borrar archivos, dependencias y salidas sin uso ([142417a](https://github.com/Patricoaa/ERPGrafico/commit/142417a283ba9bfc030a72c017f0b65fe2ec8f3d))


### 📚 Documentation

* **arquitectura:** quitar la cita a un barrel borrado ([0c8d7b5](https://github.com/Patricoaa/ERPGrafico/commit/0c8d7b50a1445a9d4cdeeeb554d576a1bb986886))

### [0.4.420](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.419...v0.4.420) (2026-12-29)


### 🚀 Maintenance

* **backend:** borrar código sin uso ([977cbd4](https://github.com/Patricoaa/ERPGrafico/commit/977cbd496ecd37979073a6f15465a58edaf4d4d0))


### 💅 Styling

* **backend:** formatear los archivos tocados ([a9d395b](https://github.com/Patricoaa/ERPGrafico/commit/a9d395b808b2848bc732a52982f9860baa765284))

### [0.4.419](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.418...v0.4.419) (2026-12-29)


### 🐛 Bug Fixes

* **core:** corregir llamadas a código que no existe ([091c533](https://github.com/Patricoaa/ERPGrafico/commit/091c533d47ccdae72ac993480e1a14c2821869f5))

### [0.4.418](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.417...v0.4.418) (2026-12-29)


### 🐛 Bug Fixes

* **core:** reconectar las señales de contactos y notificaciones ([d20aa23](https://github.com/Patricoaa/ERPGrafico/commit/d20aa234df3100fe9a1dbaffe95c9def2626b844)), closes [#982](https://github.com/Patricoaa/ERPGrafico/issues/982)


### 🧪 Testing

* ejecutar los tests que pytest no recogía y subir la cobertura mínima ([2d4dba6](https://github.com/Patricoaa/ERPGrafico/commit/2d4dba6539ae51081dd12e27fa58bf0a856d6bc8))


### 📚 Documentation

* cobertura mínima en objectives.md ([81ef9cc](https://github.com/Patricoaa/ERPGrafico/commit/81ef9cc07d54b51ef25b1407371e139b1403e08b))

### [0.4.417](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.416...v0.4.417) (2026-12-29)

### [0.4.416](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.415...v0.4.416) (2026-12-29)


### 🐛 Bug Fixes

* **ventas:** convertir la unidad en el costo, la reserva y los contadores ([bd66a25](https://github.com/Patricoaa/ERPGrafico/commit/bd66a2583bde7de3611a81daa7a096819625b50b)), closes [#974](https://github.com/Patricoaa/ERPGrafico/issues/974)

### [0.4.415](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.414...v0.4.415) (2026-12-29)


### 🐛 Bug Fixes

* **ordenes:** las líneas de venta y compra conservan su orden ([fec3f72](https://github.com/Patricoaa/ERPGrafico/commit/fec3f72fc7dd06786ee76108aa7d12e5ba922110))
* **tesoreria:** cobrar un cheque propio registra la salida del banco ([c13a456](https://github.com/Patricoaa/ERPGrafico/commit/c13a45698dba85cbea50fdcbc384a4639b1da28f))

### [0.4.414](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.413...v0.4.414) (2026-12-29)


### 📚 Documentation

* **tests:** describir la suite E2E que existe ([30e91ab](https://github.com/Patricoaa/ERPGrafico/commit/30e91abd9b951a1c2d07f7029055e176f109c98a))


### 🧪 Testing

* **e2e:** distinguir el título de la pantalla del estado vacío ([a4c644f](https://github.com/Patricoaa/ERPGrafico/commit/a4c644f9e540295acd1675326a345a18cdf607eb))
* **e2e:** estabilizar la prueba de Ctrl+K ([0db8668](https://github.com/Patricoaa/ERPGrafico/commit/0db8668f7edefeda40e056e9b26c08b3c1500092))
* **e2e:** recortar la suite nocturna a las pantallas críticas ([e5e07e9](https://github.com/Patricoaa/ERPGrafico/commit/e5e07e9052fafe59a3488efeb5e1734106c22abc)), closes [#969](https://github.com/Patricoaa/ERPGrafico/issues/969)

### [0.4.413](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.412...v0.4.413) (2026-12-29)


### 🐛 Bug Fixes

* **notas:** respetar la unidad de medida al mover stock ([d29a43b](https://github.com/Patricoaa/ERPGrafico/commit/d29a43b4a6759694ca1875d075dae2c07463657e)), closes [#972](https://github.com/Patricoaa/ERPGrafico/issues/972)


### 💅 Styling

* **billing:** acortar docstring ([bd8d546](https://github.com/Patricoaa/ERPGrafico/commit/bd8d546a09c954193ac37e9a48c0d5f8a9dc27c3))
* **billing:** acortar mensaje ([dc9477f](https://github.com/Patricoaa/ERPGrafico/commit/dc9477f5f7b89bc7a782a60026312efec23bab82))

### [0.4.412](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.411...v0.4.412) (2026-12-29)


### 🐛 Bug Fixes

* **notas:** mover cada línea de la nota cuando el producto se repite ([abc4bd3](https://github.com/Patricoaa/ERPGrafico/commit/abc4bd31b3a14f9ee10bbb5ff72897ee6f4fd27a)), closes [#968](https://github.com/Patricoaa/ERPGrafico/issues/968)

### [0.4.411](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.410...v0.4.411) (2026-12-29)


### 🐛 Bug Fixes

* **finanzas:** valor de inventario en BI y consultas de más ([e2611f6](https://github.com/Patricoaa/ERPGrafico/commit/e2611f6f12b33cc4c1097ce1e0c698869457e0f5))

### [0.4.410](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.409...v0.4.410) (2026-12-29)


### ✨ Features

* **cuadre:** la ficha del cuadre usa paneles de mesa ([3ca45b1](https://github.com/Patricoaa/ERPGrafico/commit/3ca45b17c5a5de8218517275d972fc9eb609b7b9))


### 💅 Styling

* **cuadre:** acorta una línea de la prueba ([e1d5d28](https://github.com/Patricoaa/ERPGrafico/commit/e1d5d28627dcbe8e746ad3ba539400df9a99b5da))
* **cuadre:** formato de Ruff ([a25b39b](https://github.com/Patricoaa/ERPGrafico/commit/a25b39b9c65fffa67984e1953117f553107d710d))

### [0.4.409](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.408...v0.4.409) (2026-12-29)


### 🐛 Bug Fixes

* **conciliacion:** la mesa usa el modal 3xl ([895c97f](https://github.com/Patricoaa/ERPGrafico/commit/895c97f57d45eb6b77b28d3d7a2dedee7f6664f1))
* **conciliacion:** la operación titula el movimiento de tesorería en la mesa ([e6d6022](https://github.com/Patricoaa/ERPGrafico/commit/e6d60226bc60dc92c0a72ddafa321fac10ff3ed2))

### [0.4.408](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.407...v0.4.408) (2026-12-28)


### ✨ Features

* **bandeja:** tarjeta única con código y referencia del registro ([c4ecddd](https://github.com/Patricoaa/ERPGrafico/commit/c4ecdddb92588ec6f51a8a48756dfd6cb725e7aa))


### 💅 Styling

* **core:** acortar línea de más de 100 caracteres ([6513976](https://github.com/Patricoaa/ERPGrafico/commit/65139768422bceb6a89688814d8dd868c517b3ca))

### [0.4.407](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.406...v0.4.407) (2026-12-28)


### ✨ Features

* **cuadre:** una etiqueta con el motivo y montos en columnas ([14e03da](https://github.com/Patricoaa/ERPGrafico/commit/14e03dae75986c34edf3631b0c9fb898dfc20b86))

### [0.4.406](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.405...v0.4.406) (2026-12-28)


### 🐛 Bug Fixes

* **variantes:** el selector de variantes es siempre una lista (ADR-0263) ([406f404](https://github.com/Patricoaa/ERPGrafico/commit/406f4044c1c5fe2c2aaa3454a3c8217cfb05ad85))

### [0.4.405](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.404...v0.4.405) (2026-12-28)


### ✨ Features

* **ventas:** mostrar los descuentos en las fichas y los PDF de OV y factura ([4a4aa5f](https://github.com/Patricoaa/ERPGrafico/commit/4a4aa5f8cfeaebe61e98e996d8f5465686303190))


### 💅 Styling

* **ventas:** acortar líneas de más de 100 caracteres ([48ced81](https://github.com/Patricoaa/ERPGrafico/commit/48ced818fd953645ec1b1baab6ddf15de74ed756))

### [0.4.404](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.403...v0.4.404) (2026-12-28)


### 🐛 Bug Fixes

* **analitica:** restar el descuento global de ingresos y margen ([8b79592](https://github.com/Patricoaa/ERPGrafico/commit/8b79592cb4c8a0753e5de69911195454ffa2c34d))

### [0.4.403](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.402...v0.4.403) (2026-12-28)


### 🐛 Bug Fixes

* **pos:** no perder unidades al escanear ni arrastrar o borrar descuentos ([c098e2c](https://github.com/Patricoaa/ERPGrafico/commit/c098e2ce15f50db03db5044ae25d4252ee8ae0ab))
* **pos:** sumar al precio de la unidad de la línea al volver a escanear ([bd90e15](https://github.com/Patricoaa/ERPGrafico/commit/bd90e15254d9a9fdb70e92365b860b1e3ce1d908))

### [0.4.402](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.401...v0.4.402) (2026-12-28)


### 🐛 Bug Fixes

* **contabilidad:** el asiento se abre en pestaña y el libro mayor muestra la glosa ([35f1360](https://github.com/Patricoaa/ERPGrafico/commit/35f136045f88aea8bd54c6fc73fae5b04696bfd3))

### [0.4.401](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.400...v0.4.401) (2026-12-28)


### ✨ Features

* **documentos:** fichas sin vista previa del PDF y con aviso de carga ([8dee2ed](https://github.com/Patricoaa/ERPGrafico/commit/8dee2edc4eab4283ffe968891da1863946778652))
* **finanzas:** el libro mayor del balance se abre en la pestaña de la cuenta ([7bee57e](https://github.com/Patricoaa/ERPGrafico/commit/7bee57e24c1dfc022188dcab4df133d60faba584))


### 🧪 Testing

* **contratos:** dos libros tras retirar LedgerDrawer ([a98f8cc](https://github.com/Patricoaa/ERPGrafico/commit/a98f8cc88eb4ba10714baae57265751d870b598a))

### [0.4.400](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.399...v0.4.400) (2026-12-28)


### ✨ Features

* **compras:** copiar el neto y el IVA desde el conversor ([6f8229a](https://github.com/Patricoaa/ERPGrafico/commit/6f8229a8a710c5ec5f2d8345625b6b954360135b))

### [0.4.399](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.398...v0.4.399) (2026-12-28)


### 🐛 Bug Fixes

* **compras:** confirmar una OC en borrador abre el asistente ([d8d3828](https://github.com/Patricoaa/ERPGrafico/commit/d8d382849f106b4a3780f9fcd09151514ce69653))

### [0.4.398](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.397...v0.4.398) (2026-12-28)


### 🐛 Bug Fixes

* **notas:** Documento va justo después de Productos, como en venta y compra ([6c87803](https://github.com/Patricoaa/ERPGrafico/commit/6c87803af59b844f014645b2c4ac002d39d3a50f))

### [0.4.397](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.396...v0.4.397) (2026-12-28)


### ✨ Features

* **selectors:** crear unidades desde el selector de unidad de medida ([633626a](https://github.com/Patricoaa/ERPGrafico/commit/633626acb9b8e17c7b8056b13ceb737e6d2a45fc))

### [0.4.396](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.395...v0.4.396) (2026-12-28)

### [0.4.395](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.394...v0.4.395) (2026-12-28)


### 🐛 Bug Fixes

* **notas:** pagar con el mismo servicio que OC y OV ([5bb0434](https://github.com/Patricoaa/ERPGrafico/commit/5bb0434ee6bde2198fe79ebae3b59ad6bae90bd5))
* **pagos:** registrar ventas y OC con varios medios, y saldar las NC reembolsadas ([ee9c172](https://github.com/Patricoaa/ERPGrafico/commit/ee9c172257ea799455810c6fb5e3c10335596ec9))


### 💅 Styling

* **billing:** formatear models.py ([0c1eba7](https://github.com/Patricoaa/ERPGrafico/commit/0c1eba75d66b2c16988935ce8dc14ec01a4401cb))

### [0.4.394](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.393...v0.4.394) (2026-12-28)


### 🐛 Bug Fixes

* **sii:** fecha de emisión, vínculo y avisos al registrar desde el SII ([be03bf6](https://github.com/Patricoaa/ERPGrafico/commit/be03bf6883392069dd0dd092bcae3b32a6590303))


### ⚙️ Refactors

* **billing:** acortar las vistas que informan el vínculo con el SII ([61faf72](https://github.com/Patricoaa/ERPGrafico/commit/61faf72ba2f8301e17406309eb59816ae28c2f65))

### [0.4.393](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.392...v0.4.393) (2026-12-28)


### 🐛 Bug Fixes

* **notas:** ajustar a los tipos y al largo de línea de master ([c13d439](https://github.com/Patricoaa/ERPGrafico/commit/c13d43907bcaf7e13065435389b7ff91b33808f1))
* **notas:** calcular el IVA de la auditoría con accounting/vat.py ([169b401](https://github.com/Patricoaa/ERPGrafico/commit/169b401451ea6a1346913b00c37ed2b341af7122))
* **notas:** calcular el IVA desde la línea facturada y rechazar folios repetidos ([fa4e87d](https://github.com/Patricoaa/ERPGrafico/commit/fa4e87d082c8a60ba60090532a949ad8fdf3c369))

### [0.4.392](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.391...v0.4.392) (2026-12-28)


### 🐛 Bug Fixes

* **tesorería:** abonar a Proveedores el reembolso de una compra ([5ba5c3e](https://github.com/Patricoaa/ERPGrafico/commit/5ba5c3ec4bdb6005ac5995136d23f7964f404cd9))


### 🧪 Testing

* **tesoreria:** acortar una línea ([ac736e4](https://github.com/Patricoaa/ERPGrafico/commit/ac736e455f604cbdeeeb5331f1f1edfeb4f528ce))

### [0.4.391](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.390...v0.4.391) (2026-12-28)


### 📚 Documentation

* **notas:** diseño del modal de NC/ND y filtro de documentos del SII ([ef05e01](https://github.com/Patricoaa/ERPGrafico/commit/ef05e013da2962ed985ad5e808e2fa3c9df9d046))
* **notas:** plan del modal de NC/ND y filtro del SII ([26cae29](https://github.com/Patricoaa/ERPGrafico/commit/26cae29a8c685a70871e3efad19fd96560a97653))


### ✨ Features

* **notas:** el asistente de NC/ND es un modal como el de compra ([0f75c4b](https://github.com/Patricoaa/ERPGrafico/commit/0f75c4bb14c62c51c897f104494531c6107b4262))
* **notas:** la nota se abre como modal, sin pestaña ([7302421](https://github.com/Patricoaa/ERPGrafico/commit/73024215aa8ef94bc2109c89d9303114d1127c4e))


### 🐛 Bug Fixes

* **notas:** buscar en el SII por tipo y sentido de la nota ([95bd3d8](https://github.com/Patricoaa/ERPGrafico/commit/95bd3d8149346e859aa9454c60cfdaa22dc67d36))
* **notas:** no ofrecer en compras pagos que la nota no registra ([0db1895](https://github.com/Patricoaa/ERPGrafico/commit/0db1895f5b6d160a3adcf08ecb96f1828eedb423))
* **notas:** vincular la nota al documento del SII elegido ([f795274](https://github.com/Patricoaa/ERPGrafico/commit/f7952741e9c6d23d4e28e1f9c679bf0921d9f592))

### [0.4.390](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.389...v0.4.390) (2026-12-27)


### 🐛 Bug Fixes

* **compras:** el costo unitario admite dos decimales (ADR-0254) ([0d84c21](https://github.com/Patricoaa/ERPGrafico/commit/0d84c217526248642eb2856bcb21894314903d19))


### 💅 Styling

* **compras:** acorta un docstring para el control de Ruff ([a53288c](https://github.com/Patricoaa/ERPGrafico/commit/a53288ca20f85754be9808967b31d95c7d496e81))

### [0.4.389](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.388...v0.4.389) (2026-12-27)


### ✨ Features

* **ordenes:** las líneas separan lo emitido de lo que está en borrador ([3e7007d](https://github.com/Patricoaa/ERPGrafico/commit/3e7007dc932d7a32757afd6bb169a496f81c0cca))


### 💅 Styling

* **facturacion:** línea de 100 caracteres en issued_quantity ([cd15e67](https://github.com/Patricoaa/ERPGrafico/commit/cd15e67b4bebf0e22008d864e247c43e90062be2))

### [0.4.388](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.387...v0.4.388) (2026-12-27)


### 🐛 Bug Fixes

* **compras:** renovar la clave de idempotencia tras un rechazo del servidor ([f3b8d51](https://github.com/Patricoaa/ERPGrafico/commit/f3b8d51c4b27169d6ab6408aa8f589ddb1014004))
* **ui:** un drawer abierto desde un modal se ancla por encima de él (ADR-0252) ([4e04f7c](https://github.com/Patricoaa/ERPGrafico/commit/4e04f7c4466db04ffd164a1b57d465bd393acec0))

### [0.4.387](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.386...v0.4.387) (2026-12-27)


### 🐛 Bug Fixes

* **finanzas:** el alza de los resultados ya no se pinta como mala noticia ([76c0115](https://github.com/Patricoaa/ERPGrafico/commit/76c0115e8b1098c8106f7fda5500878441db16a8))

### [0.4.386](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.385...v0.4.386) (2026-12-27)


### 🐛 Bug Fixes

* **perfil:** aclarar para qué sirve conectar mi cuenta de Nextcloud ([cdcc617](https://github.com/Patricoaa/ERPGrafico/commit/cdcc6176e14c8c13fca6c9ca0d88f17c4b6bc8e2))

### [0.4.385](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.384...v0.4.385) (2026-12-27)


### 🐛 Bug Fixes

* **buscador:** «Hoy», pantallas internas y etiquetas legibles ([110c7ca](https://github.com/Patricoaa/ERPGrafico/commit/110c7ca34b656408b3b5b8b2515730c24337d54b))

### [0.4.384](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.383...v0.4.384) (2026-12-27)


### 🐛 Bug Fixes

* **ui:** saldos sin color de ingreso y porcentajes con coma ([cfc91a8](https://github.com/Patricoaa/ERPGrafico/commit/cfc91a8091143b079e1b6cd14180526da504121e))

### [0.4.383](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.382...v0.4.383) (2026-12-27)


### 🐛 Bug Fixes

* **ui:** cierres y botones de icono en teléfono, gráficos legibles ([613214d](https://github.com/Patricoaa/ERPGrafico/commit/613214d2aa2feb9b2be99fd28f8fa12c46131b0d))

### [0.4.382](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.381...v0.4.382) (2026-12-26)

### [0.4.381](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.380...v0.4.381) (2026-12-26)


### 🐛 Bug Fixes

* **pos:** el aviso de venta sin confirmar no queda tapado y el teclado no se mueve ([2e7baa2](https://github.com/Patricoaa/ERPGrafico/commit/2e7baa2255975a91094d570af7ded01eaeffdee1)), closes [#873](https://github.com/Patricoaa/ERPGrafico/issues/873)

### [0.4.380](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.379...v0.4.380) (2026-12-26)

### [0.4.379](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.378...v0.4.379) (2026-12-26)


### 🐛 Bug Fixes

* **listas:** el mensaje de fallo dice la causa real ([f2c064b](https://github.com/Patricoaa/ERPGrafico/commit/f2c064bd07d60248322122340c57c552597a71ab)), closes [#873](https://github.com/Patricoaa/ERPGrafico/issues/873)
* **pos:** el socket de borradores reconecta con el token vigente ([1941055](https://github.com/Patricoaa/ERPGrafico/commit/19410550f358fab0ff5d31331091f0064d33de3c)), closes [#873](https://github.com/Patricoaa/ERPGrafico/issues/873)
* **sesión:** un fallo pasajero del servidor ya no cierra la sesión ([e07b7cf](https://github.com/Patricoaa/ERPGrafico/commit/e07b7cf70286ae2b424ea9e527cd3ee3e78f71a5)), closes [#873](https://github.com/Patricoaa/ERPGrafico/issues/873)

### [0.4.378](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.377...v0.4.378) (2026-12-26)


### ✨ Features

* **demo:** --keep-settings conserva empresa e integraciones al purgar ([375693e](https://github.com/Patricoaa/ERPGrafico/commit/375693ebbe2421698da6d1b25a7fa483f0b5718b))

### [0.4.377](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.376...v0.4.377) (2026-12-26)


### 🐛 Bug Fixes

* **socios:** «Transferencia» como botón secundario de la barra ([42f2af3](https://github.com/Patricoaa/ERPGrafico/commit/42f2af3ddc2a6c7c6d57c13aed230865a6e33328))

### [0.4.376](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.375...v0.4.376) (2026-12-26)


### ✨ Features

* **ui:** la analítica usa el tamaño de Configuración Global y Perfil (ADR-0250) ([810ef54](https://github.com/Patricoaa/ERPGrafico/commit/810ef5408fac837b39927d7e24b7ab5847690364))

### [0.4.375](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.374...v0.4.375) (2026-12-26)


### ✨ Features

* **ui:** sin siluetas genéricas al esperar datos, y /pos con su forma real (ADR-0247) ([68d9294](https://github.com/Patricoaa/ERPGrafico/commit/68d92948456bced4332f1d25fa10de655c8ab987))

### [0.4.374](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.373...v0.4.374) (2026-12-26)


### 🐛 Bug Fixes

* **analytics:** las cifras aplican los filtros que muestra la lista (ADR-0249) ([17714b5](https://github.com/Patricoaa/ERPGrafico/commit/17714b5e6ce86cae848e2bf4311b25abd9c8c342))

### [0.4.373](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.372...v0.4.373) (2026-12-26)


### ✨ Features

* **entity-view:** el alcance de la analítica va al pie y solo con filtros (ADR-0249) ([b4acc68](https://github.com/Patricoaa/ERPGrafico/commit/b4acc68fdd15dc851f06eefbabd19dbfb499e59f))

### [0.4.372](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.371...v0.4.372) (2026-12-26)


### ✨ Features

* **ui:** las siluetas de carga tienen la forma de su contenido (ADR-0247) ([913cc8a](https://github.com/Patricoaa/ERPGrafico/commit/913cc8a64b9fd700c6c30f7ced32e06b1659d0c5))

### [0.4.371](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.370...v0.4.371) (2026-12-26)


### 🐛 Bug Fixes

* **analitica:** los modales de analítica usan el tamaño 2xl ([b41844a](https://github.com/Patricoaa/ERPGrafico/commit/b41844a82df1fbcf33ff131eec142f353af6b9f3))

### [0.4.370](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.369...v0.4.370) (2026-12-26)


### 🐛 Bug Fixes

* **productos:** los enlaces a «Fabricables» aplican su filtro ([74c7a11](https://github.com/Patricoaa/ERPGrafico/commit/74c7a115af212db0308a713e96238935f27300d5))

### [0.4.369](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.368...v0.4.369) (2026-12-26)


### 💅 Styling

* línea larga y orden del índice de ADR ([899ddd9](https://github.com/Patricoaa/ERPGrafico/commit/899ddd9ff3dc67df815d1aa71291546df933d9f7))


### ✨ Features

* **precios:** reglas de precio para algunas variantes (ADR-0248) ([0316bca](https://github.com/Patricoaa/ERPGrafico/commit/0316bca742659635445aca15a68572b34f6f1cc4))
* **productos:** archivar y eliminar LdM, tablas sin marco e IVA del precio base en un tooltip ([cffb8d4](https://github.com/Patricoaa/ERPGrafico/commit/cffb8d4d7ddc6e14a2a6ba9148a40894a0217171))

### [0.4.368](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.367...v0.4.368) (2026-12-26)


### 🐛 Bug Fixes

* **ui:** SkeletonShell inerte al cargar y una sola silueta en Perfil (ADR-0247) ([7e6495a](https://github.com/Patricoaa/ERPGrafico/commit/7e6495a241dd6300c2d31ce7ffc6cf9dbedca6a9))

### [0.4.367](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.366...v0.4.367) (2026-12-26)


### 🐛 Bug Fixes

* **variantes:** disponibilidad y cambio de variante en el POS, y ficha más clara ([db8feb9](https://github.com/Patricoaa/ERPGrafico/commit/db8feb9b3dce85b9b9f90a80a47f5cb6cd0f5787))


### 💅 Styling

* **inventory:** formato de las pruebas del listado de productos ([da09e42](https://github.com/Patricoaa/ERPGrafico/commit/da09e4263935abe4720b18fc53da74154926a2a3))

### [0.4.366](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.365...v0.4.366) (2026-12-26)


### ✨ Features

* **ui:** extender «una región, una silueta» al resto de rutas (ADR-0247) ([ab482d2](https://github.com/Patricoaa/ERPGrafico/commit/ab482d2597f0a093fa4f4a666a3a7f74971395a4))

### [0.4.365](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.364...v0.4.365) (2026-12-26)


### ✨ Features

* **ui:** una sola silueta de carga en análisis y productos (ADR-0247) ([84079a2](https://github.com/Patricoaa/ERPGrafico/commit/84079a205eacc0f2a41981081b8d33dec7b15247))


### 🐛 Bug Fixes

* **riel:** cancelar el cierre pendiente al desmontar el menú de módulo ([c4e9e31](https://github.com/Patricoaa/ERPGrafico/commit/c4e9e31468172cae92af7d6c26721176da619048))

### [0.4.364](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.363...v0.4.364) (2026-12-26)

### [0.4.363](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.362...v0.4.363) (2026-12-26)


### 🐛 Bug Fixes

* **hoy:** los enlaces abren la vista guardada; /profile/account y /profile/personal redirigen ([c0f68c2](https://github.com/Patricoaa/ERPGrafico/commit/c0f68c293c59c1b126ac3825150bcaf62fb9052c))


### ✨ Features

* **hoy:** «Hoy» es el primer elemento del riel de módulos ([e7ab1b3](https://github.com/Patricoaa/ERPGrafico/commit/e7ab1b30ee0201d86b35bf5883cbb736fe819c73))


### 📚 Documentation

* **adr-0245:** alturas reales de fila medidas en staging ([87f3bf5](https://github.com/Patricoaa/ERPGrafico/commit/87f3bf50ebd576461ed44ecb5d5e45b19a78f7a3))

### [0.4.362](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.361...v0.4.362) (2026-12-26)


### ✨ Features

* **produccion:** contadores y filtros de «mi trabajo» (A2) y ADR-0246 «Hoy» (A1) ([8d2eafe](https://github.com/Patricoaa/ERPGrafico/commit/8d2eafe116d2c9039fa9beaed109dfa8f47fa9e3))

### [0.4.361](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.360...v0.4.361) (2026-12-26)


### 🐛 Bug Fixes

* **infra:** staging sirve las imágenes sin el optimizador de Next ([c0c33e2](https://github.com/Patricoaa/ERPGrafico/commit/c0c33e21b527b61c720f1603daf8c66520e538e4))

### [0.4.360](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.359...v0.4.360) (2026-12-26)

### [0.4.359](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.358...v0.4.359) (2026-12-26)


### 🐛 Bug Fixes

* **avisos:** zona libre sobre el pie de formularios y paneles (P2-14) ([5facece](https://github.com/Patricoaa/ERPGrafico/commit/5facece3d38f790bd354f6e8c475943332f17253))
* **pos:** favorito de la tarjeta de producto fuera del botón (P2-22) ([27794f7](https://github.com/Patricoaa/ERPGrafico/commit/27794f7e40a8733c9b74d65575bedc6470991e5b))


### ✨ Features

* **buscador:** Ctrl K navega a pantallas y acciones (A6) ([7cb4f60](https://github.com/Patricoaa/ERPGrafico/commit/7cb4f6021e0d37d9a384f0b58aabc91d1848f9ba))
* **hoy:** pantalla «Hoy» por permisos y como inicio (A4, A5, ADR-0246) ([b9bf4ca](https://github.com/Patricoaa/ERPGrafico/commit/b9bf4ca903ae5e128b8acce5da7bedec80e8747e))
* **pos:** reabrir automáticamente el borrador propio al recargar (P2-21) ([0d7b16a](https://github.com/Patricoaa/ERPGrafico/commit/0d7b16a9691fb3ae9f0066236c17a0af10a46030))
* **produccion:** vistas «Atrasadas» y «Para hoy» (A3, ADR-0246) ([b650d71](https://github.com/Patricoaa/ERPGrafico/commit/b650d719772fdf698dcd868160186bbc1a9eae9d))

### [0.4.358](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.357...v0.4.358) (2026-12-26)

### [0.4.357](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.356...v0.4.357) (2026-12-26)


### 🚀 Maintenance

* **formato:** porcentajes con coma decimal en todo el frontend (P2-6) ([0a11706](https://github.com/Patricoaa/ERPGrafico/commit/0a11706a6ad023877b5bb3a602d7ab814b167d0e))


### 🐛 Bug Fixes

* **densidad:** filas de tabla de 32 px (P2-2, ADR-0245) ([534a27a](https://github.com/Patricoaa/ERPGrafico/commit/534a27ac5fbf814790887112030fdb6bc67213d4))
* **movil:** acciones apiladas y tarjetas por defecto a 390 px (P2-7) ([fd4cac0](https://github.com/Patricoaa/ERPGrafico/commit/fd4cac009745b577fb7999b37237d7a0b8f81544))

### [0.4.356](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.355...v0.4.356) (2026-12-26)


### 🐛 Bug Fixes

* **gráficos:** ejes con escala abreviada y barras en vez de radar en Ratios (P2-9) ([46d28be](https://github.com/Patricoaa/ERPGrafico/commit/46d28bef11c79410fc314ffe9173695aa9debdc0))

### [0.4.355](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.354...v0.4.355) (2026-12-26)


### 🐛 Bug Fixes

* **táctil:** el modo táctil sigue a cualquier puntero táctil, teléfonos incluidos (P2-19, ADR-0244) ([dfbb5a6](https://github.com/Patricoaa/ERPGrafico/commit/dfbb5a655d66f5c149077fd7c548db07c7c031b4))

### [0.4.354](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.353...v0.4.354) (2026-12-26)

### [0.4.353](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.352...v0.4.353) (2026-12-26)


### ✨ Features

* **auth:** si la sesión vence, se pide la clave en un diálogo sin salir de la pantalla (P1-16) ([3aeffc6](https://github.com/Patricoaa/ERPGrafico/commit/3aeffc6409b89b97811264f03bffdf29bfa937cb))


### 🐛 Bug Fixes

* **a11y:** enlace sin botón dentro y landmark main en el contenido (P2-10, P2-11) ([2dd1c18](https://github.com/Patricoaa/ERPGrafico/commit/2dd1c1816157bf423dea5f43738cd2a9a3340067))
* **a11y:** las opciones de los selectores se anuncian y se operan con teclado (P2-22) ([40d28f9](https://github.com/Patricoaa/ERPGrafico/commit/40d28f908d218bf095de73da8bf877269f4a3684))
* **ajustes:** ancho acotado, títulos por ruta y resaltado solo de excepciones (P2-13, P2-8) ([256820b](https://github.com/Patricoaa/ERPGrafico/commit/256820b1ff0e4e4893e8243b97f2b65fe081193e))
* **ajustes:** el layout conserva el wrapper flex que exige ADR-0183 ([0d8b27e](https://github.com/Patricoaa/ERPGrafico/commit/0d8b27e86d7d09f366e2bbb95434e32bb0754f5e))
* **avisos:** la pila de toasts queda corta y colapsada (P2-14) ([d0cf8b8](https://github.com/Patricoaa/ERPGrafico/commit/d0cf8b8ca04bc6feac8b79a9b98728a1bda2a97b))
* **bandeja:** la insignia suma el total real y no la primera página (P2-20) ([3def298](https://github.com/Patricoaa/ERPGrafico/commit/3def298fde713fba8546b91c261bda5e2cc53cdf))
* **bandeja:** rechazar pide un motivo y en las OT la acción principal es Revisar OT (P1-2) ([19d9682](https://github.com/Patricoaa/ERPGrafico/commit/19d9682d380f0b9a24cbb37b8b8735295e8d82d2))
* **buscador:** el estado se muestra legible, no como código (P2-4) ([628d474](https://github.com/Patricoaa/ERPGrafico/commit/628d47469068de2de8212be5a43788b5d43aea7e))
* **contabilidad:** el libro mayor de una cuenta carga con el año en curso (P2-17) ([cf42528](https://github.com/Patricoaa/ERPGrafico/commit/cf4252880ee71cdabfaba4716af2cafce9978afb))
* **contactos:** la lista pagina en el servidor y muestra el total real (P1-17) ([c538e69](https://github.com/Patricoaa/ERPGrafico/commit/c538e698ecba1eaa1f2d8a9343bdd02ea0226d4b))
* **contraste:** el texto secundario usa el token sin opacidad y un ratchet impide más (P2-12) ([2c7b82a](https://github.com/Patricoaa/ERPGrafico/commit/2c7b82a576fea271eed42960ab6fccafde52648b))
* **errores:** el mensaje depende del tipo de fallo y el cobro avisa si no sabe si se registró (P2-15, P2-16) ([aa0d85c](https://github.com/Patricoaa/ERPGrafico/commit/aa0d85c894bf372b64f6c006a699cd7dd8ac6ae5))
* **f29:** muestra las notas que explican el IVA y quita la tasa de retención fija (P2-18) ([f4806cc](https://github.com/Patricoaa/ERPGrafico/commit/f4806cc22b01e79fa6c824b2d74e2b8012367bf9))
* **formato:** signo delante, coma decimal y 24 h en el módulo de dinero (P2-6) ([248ec8a](https://github.com/Patricoaa/ERPGrafico/commit/248ec8a1d7258b8cda2bae25b2f29e7e5abd8898))
* **gráficos:** los textos y trazos usan var(--token), no hsl(var(--token)) (P1-8) ([ed6c5aa](https://github.com/Patricoaa/ERPGrafico/commit/ed6c5aa9be44662aeae69fb6edf60698bf62f618))
* **herramientas:** pruebas e2e con rutas reales y seed_benchmark_data funcional (P2-23) ([90e0c87](https://github.com/Patricoaa/ERPGrafico/commit/90e0c874710cf832f0c3c969985e7de09550b0f3))
* **herramientas:** usuarios de demostración con permisos y CORS del POS (P2-23) ([59ff751](https://github.com/Patricoaa/ERPGrafico/commit/59ff75147bdcfb9dc8c9c9ed238ba123b3deb447))
* **órdenes:** una orden con factura en borrador dice «Falta emitir factura» (P1-6) ([78d1a30](https://github.com/Patricoaa/ERPGrafico/commit/78d1a30f1241dace88b19923c0527819a666432c))
* **perfil:** las rutas /profile/* montan su proveedor y abren (P1-1) ([a5676e7](https://github.com/Patricoaa/ERPGrafico/commit/a5676e78210e01f781278ff6dc0f01eb34e171ae))
* **pestañas:** el texto usa foreground y la tinta CMYK queda en la barra (P1-5, ADR-0243) ([e76f4c1](https://github.com/Patricoaa/ERPGrafico/commit/e76f4c1c7c17d9c911bdf75eff41e31eef77388b))
* **pos:** el cierre de caja parte sin conteo y avisa de borradores pendientes (P1-14) ([486eab8](https://github.com/Patricoaa/ERPGrafico/commit/486eab834dc03732d2b275b8939abd332f94cd28))
* **pos:** la misma persona recupera su propio bloqueo de borrador al recargar (P2-21) ([1586e4d](https://github.com/Patricoaa/ERPGrafico/commit/1586e4deda528920234793c0e2b349b6482f8d8a))
* **préstamos:** un solo saldo insoluto y sin verde en la deuda (P1-7) ([32c3468](https://github.com/Patricoaa/ERPGrafico/commit/32c34687c22bdc14581a75100a74301387895083))
* **producción:** un título y un vocabulario para la OT en todas las vistas (P1-9) ([8e3e5df](https://github.com/Patricoaa/ERPGrafico/commit/8e3e5df99580c6576936d18b09d667aea77f8000))
* **riel:** un solo menú de módulo abierto a la vez y sin robar el foco (P1-4) ([d221ca5](https://github.com/Patricoaa/ERPGrafico/commit/d221ca5302b683a02470b635e57f24a4a5d05a0e))
* **tema:** el texto sobre el verde de éxito es legible en oscuro (P1-10) ([3af9f3c](https://github.com/Patricoaa/ERPGrafico/commit/3af9f3cc151b1cd71d892100da4f2200427e2312))
* **vistas:** documentos, contactos y movimientos nacen en tabla (P2-3) ([386399b](https://github.com/Patricoaa/ERPGrafico/commit/386399b7c529bf0d29d743a4b4e6cf93bed67003))


### 🧪 Testing

* **contabilidad:** tipa el mock del libro para ESLint ([98abda0](https://github.com/Patricoaa/ERPGrafico/commit/98abda0b79912801b72989a4a11c29fe7fb1d384))
* **contactos:** tipa el mock de la API para ESLint ([07e982f](https://github.com/Patricoaa/ERPGrafico/commit/07e982f00ef51f2d345a7e5c4b64453ba64aa15d))
* **formato:** ratchet de porcentajes con coma decimal (P2-6) ([fbec0f5](https://github.com/Patricoaa/ERPGrafico/commit/fbec0f5ae71e4fd7115d865d2f2642f7ab4355aa))
* **hr:** el aviso de error del historial puede traer título y botón ([2292205](https://github.com/Patricoaa/ERPGrafico/commit/22922050780a713e658478398919d2f778851764))
* **vistas:** el canario de páginas en tarjetas cuenta las cinco declaradas ([9916ef6](https://github.com/Patricoaa/ERPGrafico/commit/9916ef6e1fefbfb4317581228a68ce340013b964))


### 💅 Styling

* **buscador:** docstring dentro del límite ([7e38cd0](https://github.com/Patricoaa/ERPGrafico/commit/7e38cd0ac293d528986f9dc9ffd577fc365cf1fe))
* **demo:** imports ordenados (ruff I001) ([272f711](https://github.com/Patricoaa/ERPGrafico/commit/272f711342bbb01e0575edb42e5c7db2933ee1b6))
* **herramientas:** líneas dentro del límite de Ruff ([ed87448](https://github.com/Patricoaa/ERPGrafico/commit/ed8744827fe48825221666a722f6945e5618d3d2))
* **pos:** comentario dentro del límite ([ec6d1e5](https://github.com/Patricoaa/ERPGrafico/commit/ec6d1e5d2361a467df4aa45ff48e0b69f15d2c3f))
* **préstamos:** docstring dentro del límite ([c78016a](https://github.com/Patricoaa/ERPGrafico/commit/c78016a8415f0bc59006326af6fd7239edc2c016))
* **préstamos:** fixture importada sin avisos de Ruff ([b994ee4](https://github.com/Patricoaa/ERPGrafico/commit/b994ee4a6256662ed4d7b6928bd49bf2271a44ec))
* **settings:** comentario dentro del límite de Ruff ([ec66eb0](https://github.com/Patricoaa/ERPGrafico/commit/ec66eb0df5334243bc2ce99985b5768c8a089a6f))

### [0.4.352](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.351...v0.4.352) (2026-12-25)


### 🐛 Bug Fixes

* **ci:** no tocar test_rbac_bundles (formato previo); la comprobación va en la prueba nueva ([e345961](https://github.com/Patricoaa/ERPGrafico/commit/e34596119fbeb28d0ae256a95ab061fe2f69aee4))


### ✨ Features

* **pos:** el vuelto se muestra al cobrar en efectivo y la confirmación nombra el monto recibido (P1-11, P1-12) ([4afa113](https://github.com/Patricoaa/ERPGrafico/commit/4afa113cbb5dfa9a70546919eabb190dc449d621))
* **workflow:** aprueba el crédito en caja quien figura en la regla de Aprobaciones ([4ec36f7](https://github.com/Patricoaa/ERPGrafico/commit/4ec36f704cc85921a008882e77c2823c34641d23))

### [0.4.351](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.350...v0.4.351) (2026-12-25)


### ✨ Features

* **inventory:** una sola tabla de LdM para la plantilla y sus variantes ([32bf8b0](https://github.com/Patricoaa/ERPGrafico/commit/32bf8b0a3e23a12f87977a54d5d3c8b65d0e51c4))

### [0.4.350](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.349...v0.4.350) (2026-12-25)

### [0.4.349](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.348...v0.4.349) (2026-12-25)


### ✨ Features

* **inventory:** existencias y códigos de las variantes en una sola tabla ([823120d](https://github.com/Patricoaa/ERPGrafico/commit/823120d7475b9cdbe2f3dce71809a76e7e3a5956))
* **inventory:** las variantes dentro de la tabla «Precio de venta» ([e3edf22](https://github.com/Patricoaa/ERPGrafico/commit/e3edf2207220873acf42807fbe50aa61e0762dfd))
* **shell:** el inicio depende de los permisos de la persona ([1239667](https://github.com/Patricoaa/ERPGrafico/commit/1239667f18cde67bd3311f981d9b1cc534948bdb))

### [0.4.348](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.347...v0.4.348) (2026-12-24)


### ✨ Features

* **inventory:** un solo modal para las variantes y nombre editable en su fila ([516fdd9](https://github.com/Patricoaa/ERPGrafico/commit/516fdd91dfabe11110b3e94c26288cc672873f74))

### [0.4.347](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.346...v0.4.347) (2026-12-24)


### 🐛 Bug Fixes

* **inventory:** nombres de variantes legibles y modal de conversión como ventana ([b1ab77f](https://github.com/Patricoaa/ERPGrafico/commit/b1ab77f6c86d12daee42f656a0bc25ce5f529e49)), closes [#851](https://github.com/Patricoaa/ERPGrafico/issues/851)

### [0.4.346](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.345...v0.4.346) (2026-12-24)


### ✨ Features

* **inventory:** convertir un producto en uno con variantes desde su ficha ([91a1fd3](https://github.com/Patricoaa/ERPGrafico/commit/91a1fd3c645bab101e9e85638b3f834edc2fbb27)), closes [#851](https://github.com/Patricoaa/ERPGrafico/issues/851)

### [0.4.345](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.344...v0.4.345) (2026-12-24)


### ✨ Features

* **inventory:** convertir un producto existente en uno con variantes ([4ea7abb](https://github.com/Patricoaa/ERPGrafico/commit/4ea7abbfae4b7126655350ca01678da4fbd97c04)), closes [#851](https://github.com/Patricoaa/ERPGrafico/issues/851)
* **inventory:** LdM de cada variante en la ficha de su plantilla ([#851](https://github.com/Patricoaa/ERPGrafico/issues/851)) ([7c2faf9](https://github.com/Patricoaa/ERPGrafico/commit/7c2faf9a371988b9e16c3bff3e59922611425aaf))

### [0.4.344](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.343...v0.4.344) (2026-12-24)


### ✨ Features

* **inventory:** un solo selector de variantes en POS, compras, LdM y OT ([#851](https://github.com/Patricoaa/ERPGrafico/issues/851)) ([8a3831f](https://github.com/Patricoaa/ERPGrafico/commit/8a3831fc56d7486b280a611a6b4eacadda4831bd))


### 💅 Styling

* **inventory:** acortar el docstring de sellable ([4dc9443](https://github.com/Patricoaa/ERPGrafico/commit/4dc9443566d3a4cf3f77dd4ed808633f9e175ce8))

### [0.4.343](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.342...v0.4.343) (2026-12-24)


### ✨ Features

* **inventory:** códigos de barras por variante con escaneo en cadena ([#851](https://github.com/Patricoaa/ERPGrafico/issues/851)) ([021c26e](https://github.com/Patricoaa/ERPGrafico/commit/021c26eb54f12f4ed9f165786b1ca63451a01415))
* **inventory:** modal «Crear variantes» y pestaña renovada ([#851](https://github.com/Patricoaa/ERPGrafico/issues/851)) ([85e704c](https://github.com/Patricoaa/ERPGrafico/commit/85e704c35ca7e874ea098626d5b35469f530a169))

### [0.4.342](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.341...v0.4.342) (2026-12-24)


### ✨ Features

* **inventory:** lista revisada de variantes en el servidor ([#851](https://github.com/Patricoaa/ERPGrafico/issues/851)) ([476353e](https://github.com/Patricoaa/ERPGrafico/commit/476353ed4bd4c729dd240ac91cfaa149e2180985))
* **inventory:** precio de cada variante en la pestaña Precios ([#851](https://github.com/Patricoaa/ERPGrafico/issues/851)) ([7c52ddc](https://github.com/Patricoaa/ERPGrafico/commit/7c52ddc2746a2cc6747f1644cc3f82a34094fb91))

### [0.4.341](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.340...v0.4.341) (2026-12-24)


### 🐛 Bug Fixes

* **inventory:** editar una variante ya no borra su precio propio ([#851](https://github.com/Patricoaa/ERPGrafico/issues/851)) ([4b82ac7](https://github.com/Patricoaa/ERPGrafico/commit/4b82ac728df2d70de6a47e915ba3c678adca1d25))


### 🧪 Testing

* **core:** has_active_bom ya llega en el listado de variantes ([d7ec8bb](https://github.com/Patricoaa/ERPGrafico/commit/d7ec8bb4d371d0b10704c9a7dcca2d2f57d87a8e))

### [0.4.340](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.339...v0.4.340) (2026-12-23)


### 📚 Documentation

* **inventory:** reubica el contrato de copiar LdM ([7c28f22](https://github.com/Patricoaa/ERPGrafico/commit/7c28f2298085cc5804e34f56debd800340f9e8ea))


### 🐛 Bug Fixes

* **inventory:** copiar la LdM a las variantes sin borrar las que ya tienen ([#851](https://github.com/Patricoaa/ERPGrafico/issues/851)) ([d9161d9](https://github.com/Patricoaa/ERPGrafico/commit/d9161d9bcacc0c3ea238071a37ecf9c91b68f4f8))
* **inventory:** CopyBomPanel usa FormStack ([fd472c7](https://github.com/Patricoaa/ERPGrafico/commit/fd472c7e00730c99d47cbd3eb35b0fb734f3c9f8))
* **inventory:** el bloqueo al copiar LdM funciona en PostgreSQL ([488c403](https://github.com/Patricoaa/ERPGrafico/commit/488c4034bf50de04c35fcb76b71fbccaae89902b))

### [0.4.339](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.338...v0.4.339) (2026-12-23)


### ✨ Features

* **inventory:** ver y restaurar variantes archivadas ([#851](https://github.com/Patricoaa/ERPGrafico/issues/851)) ([48fab28](https://github.com/Patricoaa/ERPGrafico/commit/48fab281bcc90e30e5ba461eac6f1ec083285953))

### [0.4.338](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.337...v0.4.338) (2026-12-23)

### [0.4.337](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.336...v0.4.337) (2026-12-23)


### 💅 Styling

* **production:** parte dos descripciones largas ([ae753b0](https://github.com/Patricoaa/ERPGrafico/commit/ae753b04ea774eb97cbeafb2627f8f46bc32384e))


### 🐛 Bug Fixes

* **sales:** no vender productos apagados, archivados ni plantillas ([#851](https://github.com/Patricoaa/ERPGrafico/issues/851)) ([ef1d563](https://github.com/Patricoaa/ERPGrafico/commit/ef1d563fb8128646279bf0a558e96a507dcb21c3))


### ✨ Features

* **inventory:** las variantes llevan su nombre completo y nacen de un solo servicio ([#851](https://github.com/Patricoaa/ERPGrafico/issues/851)) ([a93dbe4](https://github.com/Patricoaa/ERPGrafico/commit/a93dbe467ef05baf79d3716927afe7e8169c2990))
* **inventory:** los datos compartidos de una variante se editan en su plantilla ([#851](https://github.com/Patricoaa/ERPGrafico/issues/851)) ([1b9341d](https://github.com/Patricoaa/ERPGrafico/commit/1b9341d9dfa50bb63240fcf66234976119673ab2))


### ⚙️ Refactors

* **inventory:** VariantSharedPanel sigue la regla de sufijos ([2add217](https://github.com/Patricoaa/ERPGrafico/commit/2add21758a3770c39d1400eedce16ada723345df))

### [0.4.336](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.335...v0.4.336) (2026-12-23)


### 📚 Documentation

* **adr:** ADR-0237 pasa a Accepted con el estado de la implementación ([#825](https://github.com/Patricoaa/ERPGrafico/issues/825)) ([feb06f9](https://github.com/Patricoaa/ERPGrafico/commit/feb06f9b26c5e66b1c2e7adb9d05ca971b606f04))

### [0.4.335](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.334...v0.4.335) (2026-12-23)


### ✨ Features

* **inventory:** rango de costo con equivalentes en el análisis de la LdM ([#834](https://github.com/Patricoaa/ERPGrafico/issues/834)) ([da13ce0](https://github.com/Patricoaa/ERPGrafico/commit/da13ce0d42ee0cfdbb96c1054becb55d2cae9e7a))

### [0.4.334](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.333...v0.4.334) (2026-12-23)


### ✨ Features

* **production:** reparte el consumo entre materiales equivalentes ([#833](https://github.com/Patricoaa/ERPGrafico/issues/833)) ([48fe076](https://github.com/Patricoaa/ERPGrafico/commit/48fe076f6447e2ec7edb95f665b77dc485609e33))


### 💅 Styling

* acorta la nota del historial ([8adc327](https://github.com/Patricoaa/ERPGrafico/commit/8adc32761b8249ff101183b23dd045d365eb747e))

### [0.4.333](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.332...v0.4.333) (2026-12-23)


### 🐛 Bug Fixes

* **production:** el selector de equivalentes no usa espaciado manual entre campos ([c23950c](https://github.com/Patricoaa/ERPGrafico/commit/c23950c7ec76b8afad9734f5e755dd74ab8add9f))


### ✨ Features

* **production:** cambio manual del material equivalente en la OT (fase 3, [#832](https://github.com/Patricoaa/ERPGrafico/issues/832)) ([5f5fd13](https://github.com/Patricoaa/ERPGrafico/commit/5f5fd133fef830d58dbb5c375bda93730a99eed7))
* **production:** el análisis de órdenes agrupa los materiales de una misma línea de LdM (fase 3, [#832](https://github.com/Patricoaa/ERPGrafico/issues/832)) ([e0d82db](https://github.com/Patricoaa/ERPGrafico/commit/e0d82dba2a8a28f39d6e7d91bad1c951b6177b43))


### 💅 Styling

* acorta un docstring de test (gate de Ruff) ([8a7ff87](https://github.com/Patricoaa/ERPGrafico/commit/8a7ff878f6c4f4c20ddd3249efcf817f71024cd9))
* formato y longitud de línea para el gate de Ruff ([8c66dab](https://github.com/Patricoaa/ERPGrafico/commit/8c66dab0808e00764be3ef354ad17a88e2ad7f4e))
* restituye la firma del test y deja el docstring dentro del límite ([b96cdd9](https://github.com/Patricoaa/ERPGrafico/commit/b96cdd968a5b5a750dea9adf38448bb46f5ba712))

### [0.4.332](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.331...v0.4.332) (2026-12-23)


### ✨ Features

* **inventory:** endpoint de validación del carrito del POS con equivalentes (fase 2, [#831](https://github.com/Patricoaa/ERPGrafico/issues/831)) ([eabc2d2](https://github.com/Patricoaa/ERPGrafico/commit/eabc2d254b8e175f1b1c1a75970856458acc2d5a))


### 💅 Styling

* **inventory:** acorta una línea del docstring de cart_validation ([174789c](https://github.com/Patricoaa/ERPGrafico/commit/174789cb2048e9f447ff0af6ee5aa1ac1138f53b))

### [0.4.331](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.330...v0.4.331) (2026-12-22)

### [0.4.330](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.329...v0.4.330) (2026-12-22)

### [0.4.329](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.328...v0.4.329) (2026-12-22)


### ✨ Features

* **production:** la OT propone el primer material con stock y guarda grupo, primario y costo estándar ([#832](https://github.com/Patricoaa/ERPGrafico/issues/832)) ([45a3a33](https://github.com/Patricoaa/ERPGrafico/commit/45a3a335d769d8a4c2fd2b034e96bf0542254f57))


### 💅 Styling

* **production:** acorta el docstring a 100 columnas ([#832](https://github.com/Patricoaa/ERPGrafico/issues/832)) ([527ca33](https://github.com/Patricoaa/ERPGrafico/commit/527ca3334d388475d756a005e6578ff4ce4ddd4b))
* **production:** acorta un docstring que excedía 100 columnas ([#832](https://github.com/Patricoaa/ERPGrafico/issues/832)) ([234092a](https://github.com/Patricoaa/ERPGrafico/commit/234092aeea8e528f39d0ba2ca083c8f0a7fc2f20))

### [0.4.328](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.327...v0.4.328) (2026-12-22)


### ✨ Features

* **inventory:** la cantidad fabricable y el POS suman los materiales equivalentes ([#831](https://github.com/Patricoaa/ERPGrafico/issues/831)) ([42611ae](https://github.com/Patricoaa/ERPGrafico/commit/42611ae3e912178e8d105ddc0c1fc0ad6d49cb71))


### 🧪 Testing

* **production:** el conteo de consultas de sustitutos usa las precargas reales ([#831](https://github.com/Patricoaa/ERPGrafico/issues/831)) ([1a1c55e](https://github.com/Patricoaa/ERPGrafico/commit/1a1c55ed003339d4a6c67601e5d7db175cab7757))


### 💅 Styling

* **backend:** formato de la migración 0022 y del test de stock ([#831](https://github.com/Patricoaa/ERPGrafico/issues/831)) ([c8270d6](https://github.com/Patricoaa/ERPGrafico/commit/c8270d6211d82c52b3101621f2367b8369d3a199))

### [0.4.327](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.326...v0.4.327) (2026-12-22)


### ✨ Features

* **production:** editor de materiales equivalentes en la LdM ([#830](https://github.com/Patricoaa/ERPGrafico/issues/830)) ([fad23f6](https://github.com/Patricoaa/ERPGrafico/commit/fad23f6777e59beed9317ce32db1cf9b8bf71bc7))
* **production:** sustitutos por línea de LdM — modelo, validaciones, serializador y clonado ([#830](https://github.com/Patricoaa/ERPGrafico/issues/830)) ([db17d1b](https://github.com/Patricoaa/ERPGrafico/commit/db17d1b52c71679cc1d60a2f18077d3bae002bfd))


### 💅 Styling

* **backend:** formato de la migración 0022 ([#830](https://github.com/Patricoaa/ERPGrafico/issues/830)) ([556e716](https://github.com/Patricoaa/ERPGrafico/commit/556e71653f37bda49d22b00bc9d9e527fd81d0fe))


### 🐛 Bug Fixes

* **production:** el sustituto hereda TimeStampedModel (invariante) y el test del editor cumple la regla de inmutabilidad ([#830](https://github.com/Patricoaa/ERPGrafico/issues/830)) ([e18899b](https://github.com/Patricoaa/ERPGrafico/commit/e18899b024d80680f47bbf0848228f7767c268f7))
* **production:** las escrituras de líneas de LdM y sustitutos son atómicas ([#830](https://github.com/Patricoaa/ERPGrafico/issues/830)) ([ebdb05c](https://github.com/Patricoaa/ERPGrafico/commit/ebdb05c9209d2d4f32eb0e5b59a284dde1f62426))

### [0.4.326](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.325...v0.4.326) (2026-12-22)

### [0.4.325](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.324...v0.4.325) (2026-12-22)


### 📚 Documentation

* **adr:** ADR-0237 decide consumo repartido y rango de costo informativo ([#825](https://github.com/Patricoaa/ERPGrafico/issues/825)) ([4ed79f9](https://github.com/Patricoaa/ERPGrafico/commit/4ed79f91699844830307620f1e6129f61dffc509))
* **adr:** reescribe ADR-0237 con la revisión independiente: fases, restricciones y correcciones factuales ([#825](https://github.com/Patricoaa/ERPGrafico/issues/825)) ([19fa9c4](https://github.com/Patricoaa/ERPGrafico/commit/19fa9c42564786e06c17e31f5cd067f6e9169109))

### [0.4.324](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.323...v0.4.324) (2026-12-22)


### ⚙️ Refactors

* **production:** una sola vía de escritura de líneas de LdM ([#829](https://github.com/Patricoaa/ERPGrafico/issues/829)) ([b1a8cb3](https://github.com/Patricoaa/ERPGrafico/commit/b1a8cb38364cffb1fb060cf2370f06a46c92fc34))


### 🐛 Bug Fixes

* **inventory:** la cantidad fabricable usa el rendimiento, ignora negativos y servicios ([#829](https://github.com/Patricoaa/ERPGrafico/issues/829)) ([2154a7f](https://github.com/Patricoaa/ERPGrafico/commit/2154a7f8a0e6aca6bca16f8b23a9ba7f8da2f0b0))
* **inventory:** la cantidad fabricable usa stock disponible y el POS recibe el disponible ([#829](https://github.com/Patricoaa/ERPGrafico/issues/829)) ([9f0e4b6](https://github.com/Patricoaa/ERPGrafico/commit/9f0e4b65dffc1b86c2131f4d56b9cef8515bed29))
* **inventory:** las reservas de OT se convierten a la unidad base del componente ([#829](https://github.com/Patricoaa/ERPGrafico/issues/829)) ([1a056f5](https://github.com/Patricoaa/ERPGrafico/commit/1a056f57e33b4e8e9bade7a2d29a5ce0fd9048dd))


### 💅 Styling

* **backend:** formato y líneas largas del gate de ruff ([#829](https://github.com/Patricoaa/ERPGrafico/issues/829)) ([c2cbe8e](https://github.com/Patricoaa/ERPGrafico/commit/c2cbe8ee96cda75f776bd7af489d277673dd0f5b))

### [0.4.323](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.322...v0.4.323) (2026-12-22)


### 🧪 Testing

* **ci:** falla si el backend usa ImageMath; el ignore de pillow referencia [#839](https://github.com/Patricoaa/ERPGrafico/issues/839) ([ae95a06](https://github.com/Patricoaa/ERPGrafico/commit/ae95a06834913c950517c16a39e31cc4896d2aaa))

### [0.4.322](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.321...v0.4.322) (2026-12-21)


### 🐛 Bug Fixes

* **production:** la LdM «activa» pasa a llamarse «vigente» y deja de decir «respaldo» ([#824](https://github.com/Patricoaa/ERPGrafico/issues/824)) ([5e5b6c0](https://github.com/Patricoaa/ERPGrafico/commit/5e5b6c04651f839272a2d367a1a3233d170aae43))

### [0.4.321](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.320...v0.4.321) (2026-12-21)


### 📚 Documentation

* **adr:** ADR-0237 productos equivalentes por línea de LdM ([#825](https://github.com/Patricoaa/ERPGrafico/issues/825)) ([ae25273](https://github.com/Patricoaa/ERPGrafico/commit/ae252736766861cdf06274b69c16a47a91620096))


### ✨ Features

* **production:** retira el listado propio de LdM ([#823](https://github.com/Patricoaa/ERPGrafico/issues/823)) ([d1a9667](https://github.com/Patricoaa/ERPGrafico/commit/d1a96671c29c500c0ce924e6d4756ffeb1134971))


### ⚙️ Refactors

* **production:** retira bom.entity, ya sin pantalla que la use ([#823](https://github.com/Patricoaa/ERPGrafico/issues/823)) ([353b1ae](https://github.com/Patricoaa/ERPGrafico/commit/353b1ae77211a70a3cf55a1b03a48de4aa203fa7))


### 🐛 Bug Fixes

* **production:** list_url de production.bom apunta al catálogo ([#823](https://github.com/Patricoaa/ERPGrafico/issues/823)) ([6ac9373](https://github.com/Patricoaa/ERPGrafico/commit/6ac9373f2c733fb4ee02cd313edd50e5f6d0e2b0))

### [0.4.320](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.319...v0.4.320) (2026-12-21)


### ✨ Features

* **production:** botón de colapsar al pie del riel de pasos, riel de la OT colapsado y OT modal en el POS ([3de89a1](https://github.com/Patricoaa/ERPGrafico/commit/3de89a1028b79518f8ea9674e12a09c6ea6c2dbb))

### [0.4.319](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.318...v0.4.319) (2026-12-21)


### 🐛 Bug Fixes

* **production:** Pre-Impresión vuelve a permitir adjuntar archivos al editar ([0c0e474](https://github.com/Patricoaa/ERPGrafico/commit/0c0e474bae62dea843de3fdffed8b85f8168d127))

### [0.4.318](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.317...v0.4.318) (2026-12-21)


### ✨ Features

* **production:** aprobación al pie del centro, sin instrucciones internas y descripción opcional en OT para stock ([88dda31](https://github.com/Patricoaa/ERPGrafico/commit/88dda318b047eef0bc77513b70528f759f678127))
* **production:** las líneas de materiales y tercerizados se guardan al salir de la fila ([ba01c17](https://github.com/Patricoaa/ERPGrafico/commit/ba01c176873740b0976f173251e7c4bdf8e63e5b))


### 🐛 Bug Fixes

* **production:** la aprobación y la evidencia usan FormStack (contrato ADR-0172) ([8a7713f](https://github.com/Patricoaa/ERPGrafico/commit/8a7713f12607e9d4b0c7bf88b96096c6e651ed3b))

### [0.4.317](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.316...v0.4.317) (2026-12-21)


### 🚀 Maintenance

* **deps:** bump rapidfuzz from 3.14.7 to 4.0.1 in /backend ([46862c3](https://github.com/Patricoaa/ERPGrafico/commit/46862c37ec5a164dfdcada5dfdd96119587fd662))

### [0.4.316](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.315...v0.4.316) (2026-12-21)


### 🚀 Maintenance

* **deps:** bump the pip-minor-patch group in /backend with 5 updates ([d67ec3c](https://github.com/Patricoaa/ERPGrafico/commit/d67ec3c678e5ac09ebc4c5dcd082ed06704bed76))

### [0.4.315](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.314...v0.4.315) (2026-12-21)


### ✨ Features

* **notes:** el paso de logística ofrece elegir bodega cuando hay más de una ([c048784](https://github.com/Patricoaa/ERPGrafico/commit/c0487843425fa2695954e5f4639b9a870f72ee09))

### [0.4.314](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.313...v0.4.314) (2026-12-21)


### 🐛 Bug Fixes

* **billing:** las notas y los pagos envían multipart para no perder los archivos ([8da27cd](https://github.com/Patricoaa/ERPGrafico/commit/8da27cd2d4a71081701dbd14cb0a5080f9048c9d))

### [0.4.313](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.312...v0.4.313) (2026-12-20)


### 🐛 Bug Fixes

* **notes:** el pago de la nota llega al backend con los nombres que lee ([e20f390](https://github.com/Patricoaa/ERPGrafico/commit/e20f390859cf574655419e95ed9ed4bc05704ef1))

### [0.4.312](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.311...v0.4.312) (2026-12-20)


### 🐛 Bug Fixes

* **billing:** la nota de débito sin bodega usa la predeterminada en vez de fallar con 500 ([bce47ae](https://github.com/Patricoaa/ERPGrafico/commit/bce47ae89accf17f3a14b0a07f7b51d908e6ee97))

### [0.4.311](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.310...v0.4.311) (2026-12-20)


### 🐛 Bug Fixes

* **notes:** el paso de fabricación de la nota reconoce las líneas fabricables ([74b528b](https://github.com/Patricoaa/ERPGrafico/commit/74b528b5c855bdcfc4c1610efad7ab2b7152d172))

### [0.4.310](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.309...v0.4.310) (2026-12-20)


### ✨ Features

* **notes:** los archivos de diseño del asistente de notas llegan a la OT ([#810](https://github.com/Patricoaa/ERPGrafico/issues/810)) ([a093e05](https://github.com/Patricoaa/ERPGrafico/commit/a093e053122fd960f57a5b58832b5459748a4f2a))

### [0.4.309](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.308...v0.4.309) (2026-12-20)


### 💅 Styling

* **mfg:** acorta líneas para el control de Ruff sobre líneas nuevas ([a76128f](https://github.com/Patricoaa/ERPGrafico/commit/a76128fe25c33aa7fee75ed09fd3109e629a119c))


### 🐛 Bug Fixes

* **inventory:** el editor de plantillas con variantes no abría ([ccf3683](https://github.com/Patricoaa/ERPGrafico/commit/ccf3683179128a4562cb70e66b1d0fe8fb0f34d3))
* **mfg:** notas de débito con fabricables, despacho completo y reposición ([#402](https://github.com/Patricoaa/ERPGrafico/issues/402)) ([b34531d](https://github.com/Patricoaa/ERPGrafico/commit/b34531d8fa522e1eae31eaa6133173aa4414e05d))

### [0.4.308](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.307...v0.4.308) (2026-12-20)


### ✨ Features

* **ui:** pulido por pantalla de tarjetas, formularios, pestañas de vista y foco ([f4c004c](https://github.com/Patricoaa/ERPGrafico/commit/f4c004c8677f9303ceeca33188c4cfd89b8739f4))


### 🐛 Bug Fixes

* **ui:** riel colapsado por defecto y avatar alineado con los iconos ([e1b7c88](https://github.com/Patricoaa/ERPGrafico/commit/e1b7c881920d8fa6f55db8e0fde46e439a3bd554))

### [0.4.307](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.306...v0.4.307) (2026-12-20)


### ✨ Features

* **production:** la OT se abre como modal, sin pestaña ([a3bb202](https://github.com/Patricoaa/ERPGrafico/commit/a3bb2028a4f7b53f715a8b3269355e92be5ab5a3))
* **ui:** riel de módulos colapsable y etiquetas cortas ([bdf4969](https://github.com/Patricoaa/ERPGrafico/commit/bdf496970b0af0c54e283b6cda5a0afa9d2242bf))

### [0.4.306](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.305...v0.4.306) (2026-12-19)


### ✨ Features

* **ui:** pestañas de trabajo legibles, con nombre y menú de desbordamiento ([db14aae](https://github.com/Patricoaa/ERPGrafico/commit/db14aaefa0eb8df250db242ada2f917743f305cb))

### [0.4.305](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.304...v0.4.305) (2026-12-19)


### ✨ Features

* **ui:** niveles de superficie en modo oscuro, foco visible y salto al contenido ([df70f76](https://github.com/Patricoaa/ERPGrafico/commit/df70f76f61a1369443c10c2e0b8a5ac334209b58))

### [0.4.304](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.303...v0.4.304) (2026-12-19)


### ✨ Features

* **production:** rectificación conserva el plan y ajustes al modal de la OT ([f8f1729](https://github.com/Patricoaa/ERPGrafico/commit/f8f17296b10e6b566b28bb78a12b85f694e40e03))

### [0.4.303](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.302...v0.4.303) (2026-12-18)


### ✨ Features

* **nextcloud:** selector de carpeta raíz y errores HTTP accionables ([6951cc5](https://github.com/Patricoaa/ERPGrafico/commit/6951cc55c4010f766942449f64b2e196996e1dca))

### [0.4.302](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.301...v0.4.302) (2026-12-18)


### 🐛 Bug Fixes

* **production:** aprobación de stock, selector de Nextcloud y alta de materiales ([6ad42a3](https://github.com/Patricoaa/ERPGrafico/commit/6ad42a30732e601b41a2126da644c4bb9015ebff))

### [0.4.301](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.300...v0.4.301) (2026-12-17)


### 🐛 Bug Fixes

* **production:** quitar etiqueta redundante en archivos de diseño del wizard de OT ([0bfd3f7](https://github.com/Patricoaa/ERPGrafico/commit/0bfd3f706a446de7e8c147981dbc1869133298cc))

### [0.4.300](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.299...v0.4.300) (2026-12-17)


### 🐛 Bug Fixes

* **production:** adjuntos, numeración y planificación en el wizard de OT ([9ca5fb1](https://github.com/Patricoaa/ERPGrafico/commit/9ca5fb1ea9e47a7ca7f8bd7bf4f800f30e39b81f))
* **production:** un solo recuadro en el contacto y descripción obligatoria visible en la venta ([cc7c0b6](https://github.com/Patricoaa/ERPGrafico/commit/cc7c0b6c75b3c894d8c548353771ac8adc3dcd87))

### [0.4.299](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.298...v0.4.299) (2026-12-17)


### 🐛 Bug Fixes

* **production:** ajustes al wizard de OT ([70eafac](https://github.com/Patricoaa/ERPGrafico/commit/70eafac59c821b0368d062a1f46d4d22c26379e2))
* **production:** segunda ronda de ajustes al wizard de OT ([4d802e4](https://github.com/Patricoaa/ERPGrafico/commit/4d802e40c4bc5047339cae1f4ee2abd743f63846))

### [0.4.298](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.297...v0.4.298) (2026-12-17)


### ✨ Features

* **production:** Pre-Impresión igual que Configuración, con una sola fuente de adjuntos ([980f0a3](https://github.com/Patricoaa/ERPGrafico/commit/980f0a38f63ade2dd2a3242c5af1d78a0187afa8))

### [0.4.297](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.296...v0.4.297) (2026-12-17)


### ✨ Features

* **production:** tabla única para materiales y tercerizados ([ceae3fe](https://github.com/Patricoaa/ERPGrafico/commit/ceae3fe2e72b25f03524df620d33a1cb7a1d766a))

### [0.4.296](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.295...v0.4.296) (2026-12-17)


### 🐛 Bug Fixes

* **production:** render OT wizard as XL modal always ([ee1ef16](https://github.com/Patricoaa/ERPGrafico/commit/ee1ef163f8eb081c3cb2aa2dc7cf8653fa491d7e))

### [0.4.295](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.294...v0.4.295) (2026-12-17)


### 🐛 Bug Fixes

* **production:** rectificar unidades producidas y despachar solo lo producido ([087ff47](https://github.com/Patricoaa/ERPGrafico/commit/087ff4736f657e6899d2fca16d5bd014708d4775))

### [0.4.294](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.293...v0.4.294) (2026-12-17)


### 🧪 Testing

* **entity-view:** update partner card test for P2 layout ([c0e201b](https://github.com/Patricoaa/ERPGrafico/commit/c0e201b7d84662abe2997728ea801886d4ac21f1))


### ✨ Features

* **entity-view:** improve P2 card layouts for operational and master entities ([3c1ddbc](https://github.com/Patricoaa/ERPGrafico/commit/3c1ddbc8e6484270d4bb67f4c091dd1a1a50c2d9))
* **entity-view:** improve P3 card layouts for embedded and report collections ([2778cac](https://github.com/Patricoaa/ERPGrafico/commit/2778cac0555e028e5bce5c460289a2548589d75c))


### 🚀 Maintenance

* trigger CI ([af2c4cf](https://github.com/Patricoaa/ERPGrafico/commit/af2c4cf0e313ce1bf04bcf3207879af0cb0b96bb))
* trigger CI ([b8267d7](https://github.com/Patricoaa/ERPGrafico/commit/b8267d780d8cc76d03ca0cd8482f55cb1a3ef5d6))

### [0.4.293](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.292...v0.4.293) (2026-12-16)


### 🐛 Bug Fixes

* **production:** creación manual de OT con obligatorios y planificación ([9b58b19](https://github.com/Patricoaa/ERPGrafico/commit/9b58b194741700113bea2ca86ffe0baac3b01ccc))


### 💅 Styling

* formato de Ruff en la fase 5 ([71b8763](https://github.com/Patricoaa/ERPGrafico/commit/71b876368098c6ee20c2aedd5773c277968404ba))

### [0.4.292](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.291...v0.4.292) (2026-12-16)


### ✨ Features

* **entity-view:** improve P1 card layouts for config and overloaded entities ([9e2ce70](https://github.com/Patricoaa/ERPGrafico/commit/9e2ce70381e4e4e69e017bb4a4cc26a70d4ca856))


### 🧪 Testing

* **entity-view:** update group card test for top-media layout ([2677733](https://github.com/Patricoaa/ERPGrafico/commit/2677733aa8c854bcd782051a2a222584339f11d8))

### [0.4.291](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.290...v0.4.291) (2026-12-16)


### 🐛 Bug Fixes

* **production:** conservar la configuración de la venta al crear la OT desde una OV ([2571cb6](https://github.com/Patricoaa/ERPGrafico/commit/2571cb6ff9026ce5b62c67eab94981d5fcabbd32))

### [0.4.290](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.289...v0.4.290) (2026-12-16)


### 🐛 Bug Fixes

* **production:** integridad de stock y materiales de la OT ([95d12e4](https://github.com/Patricoaa/ERPGrafico/commit/95d12e4af8e774ac49c379587cfb62271094ab8f))

### [0.4.289](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.288...v0.4.289) (2026-12-16)


### 🐛 Bug Fixes

* **production:** las aprobaciones de etapa se pueden completar y no se saltan ([0fafba5](https://github.com/Patricoaa/ERPGrafico/commit/0fafba571b8cf0e249a38a1bb2f2b34045846c7c))


### 💅 Styling

* formato de Ruff e import sin usar ([ed1f234](https://github.com/Patricoaa/ERPGrafico/commit/ed1f234cc6926ff0e11cc244341e46a03a63d8ae))

### [0.4.288](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.287...v0.4.288) (2026-12-16)


### 🐛 Bug Fixes

* **production:** el wizard de OT no se cae ni pierde el trabajo ([ad0f529](https://github.com/Patricoaa/ERPGrafico/commit/ad0f529b96713e81e1314bc2749bf3a5aa4a8895))

### [0.4.287](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.286...v0.4.287) (2026-12-16)

### [0.4.286](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.285...v0.4.286) (2026-12-16)


### ✨ Features

* orden en todas las listas y prueba que lo exige ([3755fae](https://github.com/Patricoaa/ERPGrafico/commit/3755fae684a6382ebd735de6f09957aaaa15dfa6))


### 💅 Styling

* **core:** acortar dos líneas detectadas por el gate E501 ([6cf5985](https://github.com/Patricoaa/ERPGrafico/commit/6cf598572fb972d250660ca54fe88c396bfc01a1))

### [0.4.285](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.284...v0.4.285) (2026-12-16)


### 💅 Styling

* **inventory:** formatear selectores y tests con ruff ([402e00b](https://github.com/Patricoaa/ERPGrafico/commit/402e00b13c694fdb669b5fa2791061308b0031bb))


### ✨ Features

* **treasury:** ordenar y reorganizar la tabla de ventas del terminal ([329c7e2](https://github.com/Patricoaa/ERPGrafico/commit/329c7e24cd263294999e709de51291a24785b17d))


### 🐛 Bug Fixes

* **inventory:** acortar líneas nuevas detectadas por el gate E501 ([101c129](https://github.com/Patricoaa/ERPGrafico/commit/101c1291e944ed1ecb37e6abb85023709befcdd1))
* **inventory:** análisis de producto como modal, consumo por OT contra su plan y materiales del costo real ([f2bb79b](https://github.com/Patricoaa/ERPGrafico/commit/f2bb79b6ae976a2fcbf8d72593d8810538b806b9))

### [0.4.284](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.283...v0.4.284) (2026-12-16)


### ✨ Features

* **workflow:** comentario y evidencia con Nextcloud en las aprobaciones; sin adjunto sobrante en factura de comisiones ([cef3025](https://github.com/Patricoaa/ERPGrafico/commit/cef302582623d97e22ab7dea39f7b50812ad6600))


### 💅 Styling

* **workflow:** ruff format de test_task_events ([537ba49](https://github.com/Patricoaa/ERPGrafico/commit/537ba49fe740dd1d5d39015979f3336ea2b34c0f))


### 🐛 Bug Fixes

* **attachments:** sin descarga en referencias y selector de documentos que no se cierra ([5f4e9de](https://github.com/Patricoaa/ERPGrafico/commit/5f4e9decda74f5b7d005155b2c147e19de59ffa8))
* **workflow:** complete acepta cuerpo JSON sin nextcloud_refs ([fa3d896](https://github.com/Patricoaa/ERPGrafico/commit/fa3d8962b6d20d8bac36547071620de6bad7f6ff))
* **workflow:** vista complete bajo 20 líneas y botones con text-muted-foreground/60 en el campo con etiqueta ([59c4a8d](https://github.com/Patricoaa/ERPGrafico/commit/59c4a8d8fc635aee44be08132c3c31e98eb68643))

### [0.4.283](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.282...v0.4.283) (2026-12-16)


### ✨ Features

* **attachments:** abrir archivos de Nextcloud en el cliente local y conectar mi cuenta ([#775](https://github.com/Patricoaa/ERPGrafico/issues/775)) ([ed55d43](https://github.com/Patricoaa/ERPGrafico/commit/ed55d437e81e227381fbaf4f00d2d767a263ad9d))
* **core:** conexión de cada persona con su Nextcloud, backend ([#775](https://github.com/Patricoaa/ERPGrafico/issues/775)) ([4b07c70](https://github.com/Patricoaa/ERPGrafico/commit/4b07c70666cf5f300e378f79d11c8083cd33bbac))

### [0.4.282](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.281...v0.4.282) (2026-12-16)


### ✨ Features

* **core:** dirección para abrir enlaces de Nextcloud ([#775](https://github.com/Patricoaa/ERPGrafico/issues/775)) ([0e92e6f](https://github.com/Patricoaa/ERPGrafico/commit/0e92e6f63b43ea0e4560acec38d34e8d602d1c49))

### [0.4.281](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.280...v0.4.281) (2026-12-16)


### 📚 Documentation

* **adr:** ADR-0228 abrir archivos de Nextcloud en el cliente local ([#775](https://github.com/Patricoaa/ERPGrafico/issues/775)) ([97a8948](https://github.com/Patricoaa/ERPGrafico/commit/97a8948ecc7cf4fd8287e5637455e4d3658942e1))

### [0.4.280](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.279...v0.4.280) (2026-12-16)


### ⚙️ Refactors

* **attachments:** los adjuntos de OT y tareas pasan por attach_file ([#768](https://github.com/Patricoaa/ERPGrafico/issues/768)) ([42962e1](https://github.com/Patricoaa/ERPGrafico/commit/42962e12b77ccdb60aeb73ade8936c9f48ca35f4))


### ✨ Features

* **attachments:** Nextcloud como fuente de adjuntos, frontend ([#768](https://github.com/Patricoaa/ERPGrafico/issues/768), [#767](https://github.com/Patricoaa/ERPGrafico/issues/767)) ([40136f2](https://github.com/Patricoaa/ERPGrafico/commit/40136f2b7aefe39ed967eadd76fcca033e2af180))
* **production:** la pre-impresión adjunta archivos de Nextcloud y entidades por referencia ([#768](https://github.com/Patricoaa/ERPGrafico/issues/768)) ([a7b5c2b](https://github.com/Patricoaa/ERPGrafico/commit/a7b5c2bdbaf3fc9df09b2ebd09a75854ccca0635))

### [0.4.279](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.278...v0.4.279) (2026-12-16)


### ✨ Features

* **core:** Nextcloud como fuente de adjuntos, backend ([#768](https://github.com/Patricoaa/ERPGrafico/issues/768), [#767](https://github.com/Patricoaa/ERPGrafico/issues/767)) ([da5aac1](https://github.com/Patricoaa/ERPGrafico/commit/da5aac1cff18371d37dfb3a5e36c0fbb5c3ecf7e))


### 💅 Styling

* **core:** formato y líneas largas para el gate de Ruff ([#768](https://github.com/Patricoaa/ERPGrafico/issues/768)) ([e205884](https://github.com/Patricoaa/ERPGrafico/commit/e2058842c5ef3c53d7561bb12d48affb26bbefc4))

### [0.4.278](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.277...v0.4.278) (2026-12-16)


### ✨ Features

* **attachments:** referencias a entidades del ERP en comentarios ([#768](https://github.com/Patricoaa/ERPGrafico/issues/768), fase 2) ([49b8bb2](https://github.com/Patricoaa/ERPGrafico/commit/49b8bb2948207f227750c5087367621e7520290a))
* **core:** Attachment.kind, referencias a entidades y servicio attach ([#768](https://github.com/Patricoaa/ERPGrafico/issues/768), fase 2) ([bc4e23d](https://github.com/Patricoaa/ERPGrafico/commit/bc4e23dfac4cabe2b99f9a230f01c90ec551d1c9))


### 💅 Styling

* **core:** formato y línea larga para el gate de Ruff ([#768](https://github.com/Patricoaa/ERPGrafico/issues/768)) ([86f0fcf](https://github.com/Patricoaa/ERPGrafico/commit/86f0fcfc653629a07a60eecac49e8b65fccbd030))

### [0.4.277](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.276...v0.4.277) (2026-12-16)


### ✨ Features

* **shared:** AttachmentField y AttachmentList unificados ([#768](https://github.com/Patricoaa/ERPGrafico/issues/768), fase 1) ([8b764e0](https://github.com/Patricoaa/ERPGrafico/commit/8b764e0c56ab9a3fe9dae2ce1548b874e6789cdb))
* **shared:** consumidor único de adjuntos, fase 1 ([#768](https://github.com/Patricoaa/ERPGrafico/issues/768)) ([85d162e](https://github.com/Patricoaa/ERPGrafico/commit/85d162e2026026454a926ea0bbc6a4fb040da8cc))

### [0.4.276](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.275...v0.4.276) (2026-12-16)


### 📚 Documentation

* **adjuntos:** ADR-0226 y contrato de AttachmentField ([#768](https://github.com/Patricoaa/ERPGrafico/issues/768), fase 0) ([8edf12c](https://github.com/Patricoaa/ERPGrafico/commit/8edf12c905a4a1f7243dce76ab859f5faae18b1f))
* **adjuntos:** AttachmentList no tiene consumidores y no usa entity-view ([#768](https://github.com/Patricoaa/ERPGrafico/issues/768)) ([5650606](https://github.com/Patricoaa/ERPGrafico/commit/56506060f71c99fda2187b1bfd11fc99c5f0ce3c))

### [0.4.275](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.274...v0.4.275) (2026-12-16)


### ✨ Features

* **treasury:** acciones por fila, masivas y orden de columnas en abonos y ajustes ([#751](https://github.com/Patricoaa/ERPGrafico/issues/751)) ([446e54a](https://github.com/Patricoaa/ERPGrafico/commit/446e54af8647ce9e3321153fad2dbc11f7a4c321))
* **treasury:** mejoras de interfaz de abonos de terminal ([#751](https://github.com/Patricoaa/ERPGrafico/issues/751)) ([62caaa7](https://github.com/Patricoaa/ERPGrafico/commit/62caaa75f5aa105e2f29859d93de99e7fde74fc3))


### 📚 Documentation

* **adr:** contabilidad confirma que la factura de comisiones no lleva IVA sobre IVA ([#751](https://github.com/Patricoaa/ERPGrafico/issues/751)) ([bdd394c](https://github.com/Patricoaa/ERPGrafico/commit/bdd394c3f33d857e3039e78a4c255b49be799f04))

### [0.4.274](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.273...v0.4.274) (2026-12-15)


### 📚 Documentation

* **playbook:** correr la batería backend local como el CI ([#764](https://github.com/Patricoaa/ERPGrafico/issues/764)) ([9c4a03e](https://github.com/Patricoaa/ERPGrafico/commit/9c4a03e697bc0abdb48a2e4b50d8a16af1e575be))
* **playbook:** medir y ordenar dónde correr la batería backend ([#764](https://github.com/Patricoaa/ERPGrafico/issues/764)) ([567db8e](https://github.com/Patricoaa/ERPGrafico/commit/567db8ea9c2cde0d65fc334b5d099911834431cf))

### [0.4.273](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.272...v0.4.273) (2026-12-15)

### [0.4.272](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.271...v0.4.272) (2026-12-15)


### ✨ Features

* **treasury:** factura mensual de comisiones desde abonos (fase 4a de [#751](https://github.com/Patricoaa/ERPGrafico/issues/751)) ([36150e6](https://github.com/Patricoaa/ERPGrafico/commit/36150e60fcbd3585f8e93fcfbc40b118a2e4c45f))


### ⚙️ Refactors

* **treasury:** retirar los lotes de terminal (fase 4b de [#751](https://github.com/Patricoaa/ERPGrafico/issues/751), ADR-0225) ([e72272a](https://github.com/Patricoaa/ERPGrafico/commit/e72272ab2ae043e488fc777b87a1f2d14eea5921))

### [0.4.271](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.270...v0.4.271) (2026-12-15)


### ✨ Features

* **treasury:** mesa de ajustes y reapertura de abonos de terminal (fase 3 de [#751](https://github.com/Patricoaa/ERPGrafico/issues/751)) ([eecaf04](https://github.com/Patricoaa/ERPGrafico/commit/eecaf045efae204493c3e8d397e8e4048fd7e442))


### 🧪 Testing

* **treasury:** fixtures de abonos como funciones para no redefinirlas al importar (F811) ([e18099f](https://github.com/Patricoaa/ERPGrafico/commit/e18099fe47d64a464aaa585a9201bac915971092))

### [0.4.270](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.269...v0.4.270) (2026-12-15)


### ✨ Features

* **treasury:** confirmar, anular y registrar abonos de terminal, con su interfaz (fase 2 de [#751](https://github.com/Patricoaa/ERPGrafico/issues/751)) ([2def942](https://github.com/Patricoaa/ERPGrafico/commit/2def9424458156207e701a3226e9a9b0e54c53dc))
* **treasury:** confirmar, anular y registrar abonos de terminal, con su interfaz (fase 2 de [#751](https://github.com/Patricoaa/ERPGrafico/issues/751)) ([fd3f56d](https://github.com/Patricoaa/ERPGrafico/commit/fd3f56d28d13600b562a7eacfd13a3092acb2ea9))


### 💅 Styling

* **treasury:** partir mensaje largo del método de depósito (E501) ([ffa4ea1](https://github.com/Patricoaa/ERPGrafico/commit/ffa4ea1d336c046d1f4536a0d45d250557a0e11f))


### 🧪 Testing

* **hr:** calentar el caché de ContentType antes de contar consultas de la proforma ([42ba9b9](https://github.com/Patricoaa/ERPGrafico/commit/42ba9b90340072cf28aa234b553c1b5636866069))

### [0.4.269](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.268...v0.4.269) (2026-12-15)


### ✨ Features

* **treasury:** abonos de terminal agrupados por ID de abono (fase 1 de [#751](https://github.com/Patricoaa/ERPGrafico/issues/751)) ([b2b50fc](https://github.com/Patricoaa/ERPGrafico/commit/b2b50fc6c0826b4b0ce2bca350bc40c8087cbfe6))


### 🐛 Bug Fixes

* **treasury:** declarar la política de edición del abono de terminal (ADR-0091) ([c4a29c8](https://github.com/Patricoaa/ERPGrafico/commit/c4a29c8f33f3601534b143e889af022a7910a290))


### 💅 Styling

* **core:** formatear con Ruff las pruebas de cobertura de listas tocadas en [#759](https://github.com/Patricoaa/ERPGrafico/issues/759) ([61da344](https://github.com/Patricoaa/ERPGrafico/commit/61da34419b0a8790160fd5860f11f82fbc913927))
* **treasury:** partir comentario largo de la política del abono (E501) ([0f20819](https://github.com/Patricoaa/ERPGrafico/commit/0f208194babd12be52f2e91439910c274f1b6930))

### [0.4.268](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.267...v0.4.268) (2026-12-15)


### 📚 Documentation

* **adr:** 0223, los datos se cargan en el cliente por defecto ([#547](https://github.com/Patricoaa/ERPGrafico/issues/547)) ([9fa1439](https://github.com/Patricoaa/ERPGrafico/commit/9fa1439595e78f826b85f0929c8bf06a45c39aa2))


### ⚙️ Refactors

* **frontend:** los datos se cargan en el cliente en las nueve rutas (ADR-0223, [#547](https://github.com/Patricoaa/ERPGrafico/issues/547)) ([2ab17b4](https://github.com/Patricoaa/ERPGrafico/commit/2ab17b46a5b71862f247b113ad07673b66632176))

### [0.4.267](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.266...v0.4.267) (2026-12-15)


### ✨ Features

* **profile:** perfil de socio con movimientos y distribuciones en secciones propias ([e913fe7](https://github.com/Patricoaa/ERPGrafico/commit/e913fe75c8d606a9f805745bb54250231eb90303))

### [0.4.266](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.265...v0.4.266) (2026-12-15)


### 🐛 Bug Fixes

* **treasury:** la sincronización TUU corta no deja huecos; tablas de importaciones más claras ([2aeb40b](https://github.com/Patricoaa/ERPGrafico/commit/2aeb40b4eee53659c84bd3945d616841b6293181)), closes [#754](https://github.com/Patricoaa/ERPGrafico/issues/754)

### [0.4.265](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.264...v0.4.265) (2026-12-15)


### ✨ Features

* **accounting:** códigos, relaciones y detalle de importaciones RCV ([170b31e](https://github.com/Patricoaa/ERPGrafico/commit/170b31e72cb9c0fc918aa6c89bb1f98dd201d5a5)), closes [#545](https://github.com/Patricoaa/ERPGrafico/issues/545)

### [0.4.264](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.263...v0.4.264) (2026-12-15)


### 💅 Styling

* **treasury:** líneas dentro de 100 caracteres ([4976bf5](https://github.com/Patricoaa/ERPGrafico/commit/4976bf5803010c0329f698bb418cb743d83ea4d5))


### ✨ Features

* **treasury:** códigos, relaciones y detalle de importaciones en terminal de cobro ([57c5fa9](https://github.com/Patricoaa/ERPGrafico/commit/57c5fa909783f4d7b87083b6f322075dbf6fa8dc)), closes [#545](https://github.com/Patricoaa/ERPGrafico/issues/545)
* **treasury:** conteos arriba en el resumen de la importación TUU ([a04b892](https://github.com/Patricoaa/ERPGrafico/commit/a04b8929855316a9821e423e55b230b7c1887384)), closes [#545](https://github.com/Patricoaa/ERPGrafico/issues/545)

### [0.4.263](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.262...v0.4.263) (2026-12-15)


### 🐛 Bug Fixes

* **layout:** dar más aire a la X de las pestañas del workspace ([f31ebc3](https://github.com/Patricoaa/ERPGrafico/commit/f31ebc35f9765543ae40275c211f95d1fa53f24f))

### [0.4.262](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.261...v0.4.262) (2026-12-15)


### 🐛 Bug Fixes

* **inventory:** un PATCH parcial de producto ya no borra la unidad base ([9e25f8a](https://github.com/Patricoaa/ERPGrafico/commit/9e25f8aa34c435fa9b46855911cdf3f05590c6b5)), closes [#748](https://github.com/Patricoaa/ERPGrafico/issues/748)

### [0.4.261](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.260...v0.4.261) (2026-12-14)


### 🐛 Bug Fixes

* **inventory:** lector en recepciones y ajustes de los códigos de barras ([a2f5906](https://github.com/Patricoaa/ERPGrafico/commit/a2f59064a8d9e0241b7c5230d8a01f8902e5cf4e)), closes [#721](https://github.com/Patricoaa/ERPGrafico/issues/721)

### [0.4.260](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.259...v0.4.260) (2026-12-14)


### ✨ Features

* **sales,purchasing:** verificar entregas y recepciones con lector ([c6d085a](https://github.com/Patricoaa/ERPGrafico/commit/c6d085a24a613e1d540e1bee46259e627b6878c2)), closes [#721](https://github.com/Patricoaa/ERPGrafico/issues/721)

### [0.4.259](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.258...v0.4.259) (2026-12-14)


### ✨ Features

* **inventory:** contar con lector en el conteo de inventario ([3801a0c](https://github.com/Patricoaa/ERPGrafico/commit/3801a0c36c83b0fa935d5f9f036c3b428c7beb49)), closes [#721](https://github.com/Patricoaa/ERPGrafico/issues/721)


### 🐛 Bug Fixes

* **inventory:** no perder cuentas entre escaneos seguidos ([b01f509](https://github.com/Patricoaa/ERPGrafico/commit/b01f50939232f26b7e19e76a855838bfe1b9537b))

### [0.4.258](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.257...v0.4.258) (2026-12-14)


### ✨ Features

* **inventory:** varios códigos de barras por producto ([d8f3cc4](https://github.com/Patricoaa/ERPGrafico/commit/d8f3cc40ccfc41c35503679359f3411dc9833044)), closes [#721](https://github.com/Patricoaa/ERPGrafico/issues/721)


### 💅 Styling

* **inventory:** acorta dos docstrings que exceden el largo de línea ([c289f7d](https://github.com/Patricoaa/ERPGrafico/commit/c289f7da4418657631922c7c7b572a4bfbaefaa1))

### [0.4.257](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.256...v0.4.257) (2026-12-14)


### 🐛 Bug Fixes

* **deploy:** los archivos subidos sobreviven al despliegue ([375aa8d](https://github.com/Patricoaa/ERPGrafico/commit/375aa8d394303fc2bd90dac36495c3d0503350bc))

### [0.4.256](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.255...v0.4.256) (2026-12-14)


### 🐛 Bug Fixes

* **core:** la purga de demo borra archivos, caché y cola de Celery ([f370e95](https://github.com/Patricoaa/ERPGrafico/commit/f370e95c3a61478a027bc35e986eade28035eabf))


### 🧪 Testing

* **core:** acorta el docstring que excede el largo de línea ([62a57ba](https://github.com/Patricoaa/ERPGrafico/commit/62a57bab4cb69f94e255a62a19356fd35340ddb7))

### [0.4.255](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.254...v0.4.255) (2026-12-14)


### ✨ Features

* **compras:** wizard de compra en modal y creación de proveedor en el paso 1 ([0cea045](https://github.com/Patricoaa/ERPGrafico/commit/0cea045b27dbb7e5be6db00735fcf1b180c48431))

### [0.4.254](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.253...v0.4.254) (2026-12-14)

### [0.4.253](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.252...v0.4.253) (2026-12-14)


### 🐛 Bug Fixes

* **treasury:** auto-match confirma sus conciliaciones y ajustes de la mesa (ADR-0219) ([86fe84d](https://github.com/Patricoaa/ERPGrafico/commit/86fe84d94e8d858782511ebcb09ba17d9e530644))

### [0.4.252](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.251...v0.4.252) (2026-12-14)


### 🐛 Bug Fixes

* **ui:** suscripciones en la ficha de producto, el riel y la página de compras ([abda37d](https://github.com/Patricoaa/ERPGrafico/commit/abda37d66cceabf062f1f1d65458116834f9cdd1))

### [0.4.251](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.250...v0.4.251) (2026-12-14)


### ✨ Features

* **treasury:** mesa de conciliación en modal 2xl (ADR-0219) ([e993240](https://github.com/Patricoaa/ERPGrafico/commit/e993240b61fee2a7b0d2b716472a1cab2b904eb9))

### [0.4.250](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.249...v0.4.250) (2026-12-14)


### 🐛 Bug Fixes

* **ui:** alinear el parámetro ?modal= de los paneles de creación ([cdc7349](https://github.com/Patricoaa/ERPGrafico/commit/cdc734924f052899ffac35becfe19e5a7987033c))


### 🧪 Testing

* **ui:** quitar NewFiscalYearWizard de la lista de iconos success ([cba553f](https://github.com/Patricoaa/ERPGrafico/commit/cba553febfaaf15f4058f9940a36ba45f7f008b5))

### [0.4.249](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.248...v0.4.249) (2026-12-13)


### 🐛 Bug Fixes

* **treasury:** importar cartolas con fechas sin año en Python 3.15 ([71b12f5](https://github.com/Patricoaa/ERPGrafico/commit/71b12f5c6c10ca4c5c780fdeaac3be6c53a88737))

### [0.4.248](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.247...v0.4.248) (2026-12-13)


### 🐛 Bug Fixes

* **ci:** liberar disco antes de cada despliegue de pruebas ([9b901a3](https://github.com/Patricoaa/ERPGrafico/commit/9b901a39645d36cace0fd1bee1396e6046b97c6f))

### [0.4.247](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.246...v0.4.247) (2026-12-13)


### 🐛 Bug Fixes

* **ui:** una sola superficie en asistentes y modales con paneles (ADR-0218) ([8a60c83](https://github.com/Patricoaa/ERPGrafico/commit/8a60c83604cac77cc78134fad4eb19fab0bbea35))

### [0.4.246](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.245...v0.4.246) (2026-12-13)


### ✨ Features

* **accounting:** botones por sección en el F29 y asistente de banco en modal ([54f16b8](https://github.com/Patricoaa/ERPGrafico/commit/54f16b8e3f5b4fba8458add4e0d8cf0c84731685))

### [0.4.245](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.244...v0.4.245) (2026-12-13)


### ✨ Features

* **accounting:** acciones del cierre tributario en la línea de cada paso ([25f5b23](https://github.com/Patricoaa/ERPGrafico/commit/25f5b23fc4bd57453a07132fa437e29f1b5ac81b))

### [0.4.244](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.243...v0.4.244) (2026-12-13)


### 💅 Styling

* **accounting:** formatea las pruebas tocadas ([5c2d98a](https://github.com/Patricoaa/ERPGrafico/commit/5c2d98a5e37d7138e55ad8cd53aa5e34058a6b83))


### 🐛 Bug Fixes

* **accounting:** cierres con selector centrado y meses compactos ([af70d0c](https://github.com/Patricoaa/ERPGrafico/commit/af70d0cf0413519dcf34705fedbb88fd5debd476))
* **accounting:** el cierre anual no duplica saldos y la reapertura restaura el año ([c687d90](https://github.com/Patricoaa/ERPGrafico/commit/c687d900b2ea37d0642a77ded2cebab18d6b7d84)), closes [#728](https://github.com/Patricoaa/ERPGrafico/issues/728) [#729](https://github.com/Patricoaa/ERPGrafico/issues/729)

### [0.4.243](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.242...v0.4.243) (2026-12-13)


### ✨ Features

* **accounting:** cierres como pantalla de trabajo por ejercicio y mes ([e4b1606](https://github.com/Patricoaa/ERPGrafico/commit/e4b16065b018591be4098b8eea9d17918ba91f0e))
* **tax:** resumen de cierre por ejercicio en accounting-periods/overview (ADR-0216) ([61623f8](https://github.com/Patricoaa/ERPGrafico/commit/61623f8b43a64a36d7d1caae74847f0331af741d))


### 🐛 Bug Fixes

* **accounting:** el aviso de reabrir ejercicio dice qué períodos se reabren ([0d8b84c](https://github.com/Patricoaa/ERPGrafico/commit/0d8b84cd1dedc34b36023f79fbb4c299c475f159))
* **accounting:** reabrir el ejercicio desbloquea los asientos y deja auditoría ([c852724](https://github.com/Patricoaa/ERPGrafico/commit/c8527246add4e04f6cbe2b090f6c3235ac2cb3e4))
* **tax:** un mes con F29 y contabilidad cerrados se puede reabrir (ADR-0216) ([7edb772](https://github.com/Patricoaa/ERPGrafico/commit/7edb77217e05b84cd9ad72247a2ebddb788737ca))

### [0.4.242](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.241...v0.4.242) (2026-12-13)


### 🐛 Bug Fixes

* **search:** quita del buscador dos campos que no existen en sus modelos ([f62938d](https://github.com/Patricoaa/ERPGrafico/commit/f62938dcac5c314aa171dac34ec433d2dd8a21b9))

### [0.4.241](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.240...v0.4.241) (2026-12-13)


### 💅 Styling

* ruff format de archivos que toca la fase 2 de [#611](https://github.com/Patricoaa/ERPGrafico/issues/611) ([afdd5f4](https://github.com/Patricoaa/ERPGrafico/commit/afdd5f4a90738d92194aa0b8b31e2ed49d252ffb))
* ruff format de dos tests que toca la Task 2.3 de [#611](https://github.com/Patricoaa/ERPGrafico/issues/611) ([855dfac](https://github.com/Patricoaa/ERPGrafico/commit/855dfac675e1bb6fde53b033ad5da2f2903525c6))


### ✨ Features

* **demo:** datos de demostración con los tres tipos y contratos (ADR-0215) ([b4e8252](https://github.com/Patricoaa/ERPGrafico/commit/b4e8252f559d2033011dc5a6b1c45ed859c85f30))
* **inventory:** retira los campos de suscripción del producto (ADR-0215 Task 2.3) ([3d59ecf](https://github.com/Patricoaa/ERPGrafico/commit/3d59ecfdcbe7936aa05f91cc7acf1027012360b6))
* **inventory:** tres tipos de producto; consumible y suscripción migrados (ADR-0215 Task 2.2) ([cf2115b](https://github.com/Patricoaa/ERPGrafico/commit/cf2115b1cf476e98556921f64eea9b8893e62577))


### ⚙️ Refactors

* **inventory:** sin migración de datos de tipos (ADR-0215 fase 2) ([90db2f0](https://github.com/Patricoaa/ERPGrafico/commit/90db2f0e946585d6ad4478948f6bd37bfee15963)), closes [#725](https://github.com/Patricoaa/ERPGrafico/issues/725)


### 📚 Documentation

* **adr:** ADR-0215 pasa a Accepted ([644c6d1](https://github.com/Patricoaa/ERPGrafico/commit/644c6d1edf40e4048260ed5fc59536f8d9d4c1e7))
* estado y mapa de estados de ADR-0215 fase 2 ([6db8f56](https://github.com/Patricoaa/ERPGrafico/commit/6db8f5695a6e8c5a84ec8e81479b796adfd932a1))


### 🐛 Bug Fixes

* **accounting:** 0058 depende de inventory 0051 para poder retroceder ([4b81b34](https://github.com/Patricoaa/ERPGrafico/commit/4b81b343f9aa5c4a3507ade3d9214e74ed0ced78)), closes [#725](https://github.com/Patricoaa/ERPGrafico/issues/725)

### [0.4.240](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.239...v0.4.240) (2026-12-13)


### 💅 Styling

* ruff format de archivos que toca la fase 1 de [#611](https://github.com/Patricoaa/ERPGrafico/issues/611) ([218a24a](https://github.com/Patricoaa/ERPGrafico/commit/218a24ac84826bf814972c026bddc404298ff864))


### ✨ Features

* **purchasing:** ficha del contrato recurrente y contratos en la ficha del servicio (ADR-0215 Task 1.4) ([fff25c0](https://github.com/Patricoaa/ERPGrafico/commit/fff25c0c5cfbbc21bb1017b46c5ea582546124eb))
* **subscriptions:** el contrato recurrente con datos propios y una OC por período (ADR-0215 fase 1) ([ff6bb3d](https://github.com/Patricoaa/ERPGrafico/commit/ff6bb3d69c7f4a67def99bae3d230d02f3657bb6)), closes [#611](https://github.com/Patricoaa/ERPGrafico/issues/611)


### 📚 Documentation

* **api:** contrato de /api/inventory/subscriptions/ tras ADR-0215 fase 1 ([c86a925](https://github.com/Patricoaa/ERPGrafico/commit/c86a9250a01fc1f38e92517e45b0c342b1bf2b31))

### [0.4.239](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.238...v0.4.239) (2026-12-13)


### 🧪 Testing

* **accounting:** caracterización de cuentas por clase de producto ([#611](https://github.com/Patricoaa/ERPGrafico/issues/611)) ([b30591c](https://github.com/Patricoaa/ERPGrafico/commit/b30591cb2bbbcb58636afd75760d64cb393e9dc2))


### ⚙️ Refactors

* **frontend:** reglas de producto por atributo en lib/product-traits ([#611](https://github.com/Patricoaa/ERPGrafico/issues/611)) ([2672ef6](https://github.com/Patricoaa/ERPGrafico/commit/2672ef6cbf228ff51e92bb2ad0ff85d3e64fa9e8))
* **inventory:** reglas de producto por atributo en product_traits ([#611](https://github.com/Patricoaa/ERPGrafico/issues/611)) ([09a212b](https://github.com/Patricoaa/ERPGrafico/commit/09a212b4641aeb5096b3b03cfd75e2da34d152bc))


### 🐛 Bug Fixes

* **billing,purchasing:** cuentas de notas y ciclo de suscripción ([#611](https://github.com/Patricoaa/ERPGrafico/issues/611)) ([428bcfd](https://github.com/Patricoaa/ERPGrafico/commit/428bcfda9e843e32ad48461d71cc9026b6cfef70))


### 💅 Styling

* ruff format de archivos legacy que toca la fase 0 de [#611](https://github.com/Patricoaa/ERPGrafico/issues/611) ([eb0f857](https://github.com/Patricoaa/ERPGrafico/commit/eb0f857ed90ef78f07903767a597ad0d287d6c21))
* ruff format de purchasing/tasks.py y purchasing/models.py ([#611](https://github.com/Patricoaa/ERPGrafico/issues/611)) ([35ca8a5](https://github.com/Patricoaa/ERPGrafico/commit/35ca8a5eb4ef212f33e1222d0e2d704cdacede78))
* **tests:** parte una línea larga del docstring (gate E501) ([9166bd5](https://github.com/Patricoaa/ERPGrafico/commit/9166bd5034cdad49b5005721ca3420a2318188be))

### [0.4.238](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.237...v0.4.238) (2026-12-13)


### 📚 Documentation

* **inventory:** ADR-0215 aceptadas D1-D6 y ajustes del plan de la fase 0 ([#611](https://github.com/Patricoaa/ERPGrafico/issues/611)) ([d6f1e7c](https://github.com/Patricoaa/ERPGrafico/commit/d6f1e7c6e8cd3522707af72ba5cf114770c933b5))
* **inventory:** ADR-0215 y plan de tipos de producto por atributo y contratos recurrentes ([#611](https://github.com/Patricoaa/ERPGrafico/issues/611)) ([e7957f5](https://github.com/Patricoaa/ERPGrafico/commit/e7957f5382874842c122913465d386f47af47efd))

### [0.4.237](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.236...v0.4.237) (2026-12-13)


### 🐛 Bug Fixes

* **shared:** el riel de pasos ya no dibuja la línea vertical ([12472c3](https://github.com/Patricoaa/ERPGrafico/commit/12472c3c486465b5a69bcf21be42c865b59c14e9))

### [0.4.236](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.235...v0.4.236) (2026-12-13)


### 🐛 Bug Fixes

* **shared:** GenericWizard no se cierra solo al completar ([b2b5ecf](https://github.com/Patricoaa/ERPGrafico/commit/b2b5ecfbfc09e6122b173459fb46132a258321b8))

### [0.4.235](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.234...v0.4.235) (2026-12-13)


### ✨ Features

* **treasury:** el asistente de banco usa el riel de pasos y el patrón de drawer ([8d5e04d](https://github.com/Patricoaa/ERPGrafico/commit/8d5e04d4b9cb38200d0f50c4c85d996e1b556055)), closes [#668](https://github.com/Patricoaa/ERPGrafico/issues/668)


### 🧪 Testing

* **treasury:** el asistente de banco entra en la lista de wizards del ratchet de drawers ([2988823](https://github.com/Patricoaa/ERPGrafico/commit/2988823a97e57ee1fdf362e68e8142adf39cdaa4))

### [0.4.234](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.233...v0.4.234) (2026-12-13)


### ✨ Features

* **treasury:** el alta de banco se guarda entera al confirmar ([098b7e3](https://github.com/Patricoaa/ERPGrafico/commit/098b7e309a896cb5e40e223d9f1de5047599c130)), closes [#668](https://github.com/Patricoaa/ERPGrafico/issues/668)


### 💅 Styling

* **treasury:** aplica ruff format a serializers.py ([a994b5d](https://github.com/Patricoaa/ERPGrafico/commit/a994b5d43d52a648d11f3f75a4a7cf5914854810))

### [0.4.233](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.232...v0.4.233) (2026-12-13)


### 🐛 Bug Fixes

* **treasury:** los asistentes de banco y cuenta crean tarjetas y no se cierran al fallar ([0cd0be0](https://github.com/Patricoaa/ERPGrafico/commit/0cd0be03b5ea6f0b0724e137eedad1aba93302d0)), closes [#668](https://github.com/Patricoaa/ERPGrafico/issues/668)

### [0.4.232](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.231...v0.4.232) (2026-12-13)


### 🐛 Bug Fixes

* **dev:** recarga del backend al editar y media legible en el dev de Oracle ([0be9b09](https://github.com/Patricoaa/ERPGrafico/commit/0be9b09fba1dd6b2deff4b8702e754f4fca08ce6))

### [0.4.231](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.230...v0.4.231) (2026-12-13)


### 🐛 Bug Fixes

* **sales:** quita las cuotas que el checkout de ventas ignoraba ([1a2d288](https://github.com/Patricoaa/ERPGrafico/commit/1a2d2881077c368ac4fcdf872dc62c881d6678cf))

### [0.4.230](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.229...v0.4.230) (2026-12-13)


### 💅 Styling

* **backend:** parte las líneas largas que exige el gate por diff ([d8508aa](https://github.com/Patricoaa/ERPGrafico/commit/d8508aa784d28382d96f81e679fc7f8234e526e1))
* **backend:** parte las líneas largas restantes ([68f636f](https://github.com/Patricoaa/ERPGrafico/commit/68f636f84f3ca93e114041d1af380459c88ef810))


### 🐛 Bug Fixes

* **core:** el índice de búsqueda no añade un savepoint por fila ([bb5d0e4](https://github.com/Patricoaa/ERPGrafico/commit/bb5d0e4d45df9da4fe4453f81f548e45dfb771a5))
* deja de tragar excepciones y activa S110/S112 ([e01029c](https://github.com/Patricoaa/ERPGrafico/commit/e01029cbac99422584749b3999333e2e91fce819)), closes [#707](https://github.com/Patricoaa/ERPGrafico/issues/707)

### [0.4.229](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.228...v0.4.229) (2026-12-12)

### [0.4.228](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.227...v0.4.228) (2026-12-12)


### ✨ Features

* **layout:** muestra las iniciales de la empresa cuando no hay logo ([d40c982](https://github.com/Patricoaa/ERPGrafico/commit/d40c982bd8644cae7d46931a9de7f91eca6a15cc))
* **layout:** mueve el botón de analítica a la barra de pestañas (ADR-0158 Enmienda 1) ([ccd1730](https://github.com/Patricoaa/ERPGrafico/commit/ccd1730f579860a71673c4c63d55ea6972eecc35))


### 🐛 Bug Fixes

* **media:** resolveMediaUrl devuelve cadena vacía y amplía los hosts de next/image ([840cffa](https://github.com/Patricoaa/ERPGrafico/commit/840cffaeba656053716aef2dee66d9b48386ccda))


### 🚀 Maintenance

* borra codemods de un solo uso de la raíz ([7be8b14](https://github.com/Patricoaa/ERPGrafico/commit/7be8b14bc1b836536196aacac39a5c7498ff1c81))


### 📚 Documentation

* **adr:** acepta ADR-0211 (Ruff fail-closed) ([b4a4c74](https://github.com/Patricoaa/ERPGrafico/commit/b4a4c74b463ab196bc4ae1741084aaf9d4600f8c)), closes [#705](https://github.com/Patricoaa/ERPGrafico/issues/705)

### [0.4.227](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.226...v0.4.227) (2026-12-12)


### 🚀 Maintenance

* **backend:** borra scripts de depuración sin referencias ([80998a0](https://github.com/Patricoaa/ERPGrafico/commit/80998a07862e817ac4819132c7458042bbdb22c6))


### 💅 Styling

* **backend:** parte las líneas largas que exige el gate por diff ([5cbfd86](https://github.com/Patricoaa/ERPGrafico/commit/5cbfd867280d3d36a7731842a1fb923ba7fdbdc1))

### [0.4.226](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.225...v0.4.226) (2026-12-12)


### 💅 Styling

* **layout:** ajusta avatar y nombre del menú de usuario en el sidebar ([74f51ae](https://github.com/Patricoaa/ERPGrafico/commit/74f51ae586952ac2ab733f67c960429784a900c6))

### [0.4.225](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.224...v0.4.225) (2026-12-12)


### 🧪 Testing

* **api:** deja sin pendientes la prueba de consultas de G43 ([#583](https://github.com/Patricoaa/ERPGrafico/issues/583)) ([a7d11b0](https://github.com/Patricoaa/ERPGrafico/commit/a7d11b0db51289369788d42cdc40bafd603da580))

### [0.4.224](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.223...v0.4.224) (2026-12-12)


### 🐛 Bug Fixes

* **api:** cubre el resto de los listados sin consultas por fila ([#583](https://github.com/Patricoaa/ERPGrafico/issues/583)) ([fd94203](https://github.com/Patricoaa/ERPGrafico/commit/fd94203b160d1e07b640c195ea0d25f788f4d9c3))

### [0.4.223](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.222...v0.4.223) (2026-12-12)


### ✨ Features

* **layout:** atajo de tema en el menú de Cuenta ([6a88b73](https://github.com/Patricoaa/ERPGrafico/commit/6a88b73e6b7a554e92e4e106ba65066173dab377))


### 💅 Styling

* **layout:** alinea el menú de Cuenta sobre el avatar ([56c2841](https://github.com/Patricoaa/ERPGrafico/commit/56c2841d6e1152fcee13db1f206dd6f885ef6e37))

### [0.4.222](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.221...v0.4.222) (2026-12-12)


### 🐛 Bug Fixes

* **api:** segunda tanda de listados sin consultas por fila ([#583](https://github.com/Patricoaa/ERPGrafico/issues/583)) ([224b3c3](https://github.com/Patricoaa/ERPGrafico/commit/224b3c389ce95f7f53c4eb21a8828116a78bc1b7))

### [0.4.221](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.220...v0.4.221) (2026-12-12)


### ✨ Features

* **layout:** refina sidebar y barra de tabs con superficie tonal ([6775ddf](https://github.com/Patricoaa/ERPGrafico/commit/6775ddf952c143dcea7179dd3626aa2b7456abf4))


### 🧪 Testing

* **layout:** actualiza contrato tipográfico para nav h-control-sm ([7f173e2](https://github.com/Patricoaa/ERPGrafico/commit/7f173e2c3852036b499e4601a0dff7d250904bda))

### [0.4.220](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.219...v0.4.220) (2026-12-12)


### 🐛 Bug Fixes

* **api:** los listados dejan de consultar fila por fila ([#583](https://github.com/Patricoaa/ERPGrafico/issues/583)) ([e0924b4](https://github.com/Patricoaa/ERPGrafico/commit/e0924b48d890455ad06bdd3ed1d5d2570a1e10a0))

### [0.4.219](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.218...v0.4.219) (2026-12-12)


### 🐛 Bug Fixes

* **accounting:** las cuentas padre acumulan Debe/Haber/Saldo de sus hijas ([#655](https://github.com/Patricoaa/ERPGrafico/issues/655)) ([78f8ef6](https://github.com/Patricoaa/ERPGrafico/commit/78f8ef69fdff1e2f90f1ff45e8648eee3bcec25f))

### [0.4.218](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.217...v0.4.218) (2026-12-12)


### 🐛 Bug Fixes

* **orders:** «Crear OT» solo en líneas de taller sin OT ([#660](https://github.com/Patricoaa/ERPGrafico/issues/660)) ([eeb9ae7](https://github.com/Patricoaa/ERPGrafico/commit/eeb9ae761030357ee4d97896960d8359a518e8f6))

### [0.4.217](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.216...v0.4.217) (2026-12-12)


### ⚙️ Refactors

* **entity-view:** retirar viewPolicy del registro (ADR-0210, [#682](https://github.com/Patricoaa/ERPGrafico/issues/682)) ([88bd1e0](https://github.com/Patricoaa/ERPGrafico/commit/88bd1e0b67267fab664be227ac1d674806f78c43))

### [0.4.216](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.215...v0.4.216) (2026-12-12)


### ✨ Features

* **entity-view:** el toggle de vista sale de lo que Collection.View renderiza (ADR-0210) ([ae3677d](https://github.com/Patricoaa/ERPGrafico/commit/ae3677df3054eb6c1f9e738c5bbf71aeba56a5da))

### [0.4.215](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.214...v0.4.215) (2026-12-12)


### 🐛 Bug Fixes

* **skeleton:** barrido de RR. HH., producción, compras y ventas a loading.tsx solo chrome (ADR-0209) ([9ed871f](https://github.com/Patricoaa/ERPGrafico/commit/9ed871ff6b58994ca594d58e443dc9bfca76215c))


### 🧪 Testing

* **skeleton:** quitar LEGACY, la regla de loading.tsx de colecciones no admite excepciones ([4f74d57](https://github.com/Patricoaa/ERPGrafico/commit/4f74d571ea31549f5d431255e00faca4986dabad)), closes [#689](https://github.com/Patricoaa/ERPGrafico/issues/689) [#693](https://github.com/Patricoaa/ERPGrafico/issues/693)

### [0.4.214](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.213...v0.4.214) (2026-12-12)


### 🐛 Bug Fixes

* **skeleton:** barrido de contabilidad y finanzas a loading.tsx solo chrome (ADR-0209) ([ca6abe9](https://github.com/Patricoaa/ERPGrafico/commit/ca6abe9e09ebdc87e6f03059d046a7fe99b840b9))
* **skeleton:** barrido de tesorería a loading.tsx solo chrome (ADR-0209) ([e622c88](https://github.com/Patricoaa/ERPGrafico/commit/e622c8810716909a7c79ff9be5c0854cf5fc4339))

### [0.4.213](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.212...v0.4.213) (2026-12-12)


### 🐛 Bug Fixes

* **skeleton:** barrido de inventario a loading.tsx solo chrome (ADR-0209) ([95a0053](https://github.com/Patricoaa/ERPGrafico/commit/95a005311e7dc4cd065c79bb972ab41fb3e49751))

### [0.4.212](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.211...v0.4.212) (2026-12-12)


### 📚 Documentation

* aceptar ADR-0209 y enmendar contratos de skeleton y barra de colección ([4f033a1](https://github.com/Patricoaa/ERPGrafico/commit/4f033a184a8a9f313c5c99448d68fb6a00250735)), closes [#687](https://github.com/Patricoaa/ERPGrafico/issues/687)
* **skeleton:** las fronteras ancestras de loading.tsx también son solo chrome ([d1119e9](https://github.com/Patricoaa/ERPGrafico/commit/d1119e98248a422035a23ca46a7bab2f2a05eda2))


### 🐛 Bug Fixes

* **skeleton:** loading.tsx del dashboard y de los módulos pasan a solo chrome (ADR-0209) ([a39e0d0](https://github.com/Patricoaa/ERPGrafico/commit/a39e0d03385d6cd87b080aa9622f1d73f8bc66f9))

### [0.4.211](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.210...v0.4.211) (2026-12-12)

### [0.4.210](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.209...v0.4.210) (2026-12-12)


### 🐛 Bug Fixes

* **entity-view:** enlazar ?view= en 4 ClientView con tarjeta y dar tarjeta a FiscalMatch ([bc425ba](https://github.com/Patricoaa/ERPGrafico/commit/bc425ba1e952d6309f49fabf5bf39d650bc4e555))


### 🧪 Testing

* **entity-view:** contrato de política de vistas del registry y viewPolicy de conteos ([0ff893c](https://github.com/Patricoaa/ERPGrafico/commit/0ff893c61966a8573bce4a0a9eaac01916bac1d0))


### 📚 Documentation

* **adr:** 0209 una región, un dueño para el skeleton de carga de rutas con colección ([9a2700a](https://github.com/Patricoaa/ERPGrafico/commit/9a2700a0ed0a3818fd58751934664806dba571e9))


### ✨ Features

* **skeleton:** piloto de loading.tsx solo chrome en rutas con colección (ADR-0209) ([42de38a](https://github.com/Patricoaa/ERPGrafico/commit/42de38a5f364cacc0f8aed54c835179fe760e509))

### [0.4.209](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.208...v0.4.209) (2026-12-12)


### 🐛 Bug Fixes

* **hooks:** useViewMode escribe ?view= cuando la preferencia llega tarde ([3530ae0](https://github.com/Patricoaa/ERPGrafico/commit/3530ae0120b83ebd0ea546945daed5bf5153b132))

### [0.4.208](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.207...v0.4.208) (2026-12-12)


### ✨ Features

* **entity-view:** Blobatar dentro de ContactLink y tabla de contactos con stack de identidad ([60af0b2](https://github.com/Patricoaa/ERPGrafico/commit/60af0b2d93907b747675be0b0726d8d15b6e7da8))

### [0.4.207](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.206...v0.4.207) (2026-12-12)


### ✨ Features

* **entity-view:** avatar Blobatar en columnas de contacto y sin insignias de rol por defecto ([8ccf0d0](https://github.com/Patricoaa/ERPGrafico/commit/8ccf0d0c2566e9bd85f7b0941dd8090e1fdc94bd))


### 🧪 Testing

* **contrast:** quitar contact.entity de la allowlist de iconos success ([cabf204](https://github.com/Patricoaa/ERPGrafico/commit/cabf204d9467d004133c2bc7125a194123f7fe12))

### [0.4.206](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.205...v0.4.206) (2026-12-12)


### 🐛 Bug Fixes

* **ui:** CTA de banners en ghost y banners del panel de cuadre a todo el ancho ([8846014](https://github.com/Patricoaa/ERPGrafico/commit/88460144984dc1ba878c57a8308050692d17f22d))

### [0.4.205](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.204...v0.4.205) (2026-12-12)


### 🐛 Bug Fixes

* **dev:** apagar la caché persistente de Turbopack en el dev server de Oracle ([9f4b587](https://github.com/Patricoaa/ERPGrafico/commit/9f4b587a5a08d61f994c1077e2ba7a7ed69856d2))

### [0.4.204](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.203...v0.4.204) (2026-12-12)


### ✨ Features

* suscripciones con dueDate y username del autor de comentarios como semilla de avatar ([d1fe53d](https://github.com/Patricoaa/ERPGrafico/commit/d1fe53d74ecb0dc20d71179795e1369f36c5e8ff))

### [0.4.203](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.202...v0.4.203) (2026-12-12)


### 🐛 Bug Fixes

* **shared:** DataCell.Progress sin resplandor verde al completar ([7d03c86](https://github.com/Patricoaa/ERPGrafico/commit/7d03c86880e00718d03165e010ff7f2c39e9ccfb))


### ✨ Features

* **entity-view:** kind núcleo dueDate — vencimiento con lectura en palabras (ADR-0208) ([4e85e3f](https://github.com/Patricoaa/ERPGrafico/commit/4e85e3f3a8e283914248f7b4d5b9e76ef6835c0c))
* **entity-view:** Origen de asientos por excepción y semilla de avatar por username ([262fc21](https://github.com/Patricoaa/ERPGrafico/commit/262fc21f5c59c738f2b9ce5df7212160ce4bc2c1))

### [0.4.202](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.201...v0.4.202) (2026-12-12)


### ✨ Features

* **entity-view:** fase 3b — hubStatus nombra la etapa siguiente ([#656](https://github.com/Patricoaa/ERPGrafico/issues/656)) ([3172eec](https://github.com/Patricoaa/ERPGrafico/commit/3172eec59145ead08185d5178f859a7593bf4404))

### [0.4.201](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.200...v0.4.201) (2026-12-11)


### ✨ Features

* **entity-view:** fase 3a — estado por excepción (StatusBadge quiet, status.emphasis, ADR-0207) ([598a41e](https://github.com/Patricoaa/ERPGrafico/commit/598a41eefbe651c4e3edbd67e10019c74e5f6123))
* **entity-view:** fase 3c — progress con umbrales (lleno como alerta) ([c6185a1](https://github.com/Patricoaa/ERPGrafico/commit/c6185a1d457eb232307454b0ac751d538a35f804))

### [0.4.200](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.199...v0.4.200) (2026-12-11)

### [0.4.199](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.198...v0.4.199) (2026-12-11)


### ⚙️ Refactors

* **entity-view:** fase 2c — el leading avatar usa Blobatar estático, con avatarKey ([171f263](https://github.com/Patricoaa/ERPGrafico/commit/171f263c288b750c87bab769e0c490649278ac34))


### ✨ Features

* **entity-view:** fase 2b-2 — prefijo de folio atenuado y docRef en mono ([6f606fd](https://github.com/Patricoaa/ERPGrafico/commit/6f606fdddcb5b207217e847a433c453ff833b546))
* **entity-view:** fase 2c — stack con leading avatar (empleados y usuarios) ([cb383ec](https://github.com/Patricoaa/ERPGrafico/commit/cb383ecf3cc7a061ab53165f0104873c46bedc88))
* **entity-view:** fase 2d — date.relative y money.emphasis=total ([9448329](https://github.com/Patricoaa/ERPGrafico/commit/94483290e1b8e3e117da228358bdc4fa18f537cb))

### [0.4.198](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.197...v0.4.198) (2026-12-11)


### ✨ Features

* **entity-view:** fase 2b-1 — símbolo de moneda atenuado en DataCell.Currency ([109d2fc](https://github.com/Patricoaa/ERPGrafico/commit/109d2fccd4a807b1967476c337d92f6d75d06fcb))


### 🧪 Testing

* **entity-view:** CellOptions.wave2 lee el texto completo del monto ([fdc64fb](https://github.com/Patricoaa/ERPGrafico/commit/fdc64fbb67598b37a8542cea46bfcca47b7700b8)), closes [#666](https://github.com/Patricoaa/ERPGrafico/issues/666) [#663](https://github.com/Patricoaa/ERPGrafico/issues/663)

### [0.4.197](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.196...v0.4.197) (2026-12-11)


### 📚 Documentation

* **audit:** fases 2b-2d de las celdas pendientes, con inventario de consumidores y tests ([1b36148](https://github.com/Patricoaa/ERPGrafico/commit/1b361487e217c70fa11a43b7830551d14ab05610))

### [0.4.196](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.195...v0.4.196) (2026-12-11)


### 🐛 Bug Fixes

* **dev:** no cachear /_next/ en nginx de desarrollo ([2f32dd7](https://github.com/Patricoaa/ERPGrafico/commit/2f32dd7b88121ee7df4d3de535d1e4dfb2dbefb3))

### [0.4.195](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.194...v0.4.195) (2026-12-11)


### ✨ Features

* **entity-view:** oleada 2 de celdas — dateRange compacto, money zero=dash, stack con 2xs ([cd1780a](https://github.com/Patricoaa/ERPGrafico/commit/cd1780a985c47e92f3d29a1c530343d9865d04e9))

### [0.4.194](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.193...v0.4.194) (2026-12-11)


### ✨ Features

* **entity-view:** oleada 1 de celdas — códigos y cifras en JetBrains Mono, tamaño 2xs ([f3646a7](https://github.com/Patricoaa/ERPGrafico/commit/f3646a70dd6876ee348fd9c59f1c28a1618c2b3a))

### [0.4.193](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.192...v0.4.193) (2026-12-11)


### 🐛 Bug Fixes

* **entity-view:** lecturas de campos que el serializer no envía (KNOWN 18 → 8, todos falsos positivos) ([f652300](https://github.com/Patricoaa/ERPGrafico/commit/f6523006398199712ca1ed77666aa29a37c2ca2b))

### [0.4.192](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.191...v0.4.192) (2026-12-11)


### ✨ Features

* **entity-view:** fase 3 (tesorería) — maestros sin Estado y préstamo con banco apilado ([9b0999c](https://github.com/Patricoaa/ERPGrafico/commit/9b0999cf288c47d18059a8ed164cc071c3cd9843))

### [0.4.191](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.190...v0.4.191) (2026-12-11)


### ✨ Features

* **entity-view:** fase 2 (RR. HH. y usuarios) — stack en empleados, usuarios y liquidaciones ([1f0f1db](https://github.com/Patricoaa/ERPGrafico/commit/1f0f1dbddc9d50da33f64ddcfa721636c887c2ec))

### [0.4.190](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.189...v0.4.190) (2026-12-11)


### ✨ Features

* **entity-view:** fase 2 (inventario) — maestros sin columna Estado y archivados atenuados ([77a7f40](https://github.com/Patricoaa/ERPGrafico/commit/77a7f40d4e145d8898548c4d038f0d28f2ea2352))

### [0.4.189](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.188...v0.4.189) (2026-12-11)


### ✨ Features

* **entity-view:** fase 1 de las recetas — columnas de las pantallas más usadas ([f6aec20](https://github.com/Patricoaa/ERPGrafico/commit/f6aec205eb92a62cefa77bf02b8c0929229ea1ad))

### [0.4.188](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.187...v0.4.188) (2026-12-11)


### ✨ Features

* **entity-view:** fase 0 de las recetas — datos que faltaban y evidencia de línea y movimiento ([101319e](https://github.com/Patricoaa/ERPGrafico/commit/101319e6db727604bf52611b37de12a55b02370d))

### [0.4.187](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.186...v0.4.187) (2026-12-11)


### 📚 Documentation

* **entity-view:** recetas de presentación por tipo de entidad (ADR-0206) ([12ed1d1](https://github.com/Patricoaa/ERPGrafico/commit/12ed1d19530984414abf163b4ee13abd2f481469))
* **plan:** migración completa a las recetas de entity-view ([2a30175](https://github.com/Patricoaa/ERPGrafico/commit/2a30175e950265535858bcebb42271cb0d882935))

### [0.4.186](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.185...v0.4.186) (2026-12-11)


### 🐛 Bug Fixes

* **audit:** el test de contrato deja de depender del orden de los archivos ([1eb086d](https://github.com/Patricoaa/ERPGrafico/commit/1eb086d8a9864c3d484bf055b6770932e1d093a4))

### [0.4.185](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.184...v0.4.185) (2026-12-11)


### 🐛 Bug Fixes

* **entity-view:** el kind stack renderiza dos líneas también en la celda principal ([1d82514](https://github.com/Patricoaa/ERPGrafico/commit/1d82514a0b5b6555a8cb7700152e508fbc5b4ecb))


### ✨ Features

* **entity-view:** kind stack en productos, folio vuelve a su columna y ADR-0206 ([67fa254](https://github.com/Patricoaa/ERPGrafico/commit/67fa254f2170476fbddb2004d5f0bca48c180834))
* **entity-view:** prototipo de stack en documentos tributarios de venta y contactos ([25377d6](https://github.com/Patricoaa/ERPGrafico/commit/25377d64423d24fa71fb870c495e2e882e4d7d85))
* **entity-view:** prototipo del kind stack, aplicado a la tabla de OT ([1957f76](https://github.com/Patricoaa/ERPGrafico/commit/1957f76b339d046df227f7a4af4f7ea905efd012))

### [0.4.184](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.183...v0.4.184) (2026-12-11)


### 🧪 Testing

* **entity-view:** contrato entidad↔serializer como ratchet en CI ([9b21ccc](https://github.com/Patricoaa/ERPGrafico/commit/9b21ccc0d244029bccc1dc9c6eedd331f8e6a590))

### [0.4.183](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.182...v0.4.183) (2026-12-11)


### 🐛 Bug Fixes

* **api:** la lista envía el costo de las recepciones de compra y el cliente de las devoluciones de venta ([7649b03](https://github.com/Patricoaa/ERPGrafico/commit/7649b03eca202fc4e3d4457362632b13c47770dd))

### [0.4.182](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.181...v0.4.182) (2026-12-11)


### ✨ Features

* **audit:** script que cruza entidades, tipos TS y serializers, con su informe ([af3e416](https://github.com/Patricoaa/ERPGrafico/commit/af3e416b20263d45fe05b3c9d314e22687545196))


### 📚 Documentation

* **audit:** análisis de tablas con capturas reales del dev server y alcance acordado ([efbcc83](https://github.com/Patricoaa/ERPGrafico/commit/efbcc8317f69b2140c02a88f06054a92c34a7e5f))
* **audit:** confirma en pantalla los candidatos de la auditoría de datos ([6ce1c87](https://github.com/Patricoaa/ERPGrafico/commit/6ce1c8755e0270efa25dba32f5351f13fdcb3a1d))

### [0.4.181](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.180...v0.4.181) (2026-12-11)


### ✨ Features

* **demo:** setup_demo_data --with-transactions siembra pedidos, facturas, cobros, OT, compras y POS ([f9f3b55](https://github.com/Patricoaa/ERPGrafico/commit/f9f3b553b5a44be432f4ab632e9ad2179b940d60))


### ⚙️ Refactors

* **inventory:** la nota de LdM de variantes pasa a Section.Note y SectionNote se compacta ([d6787f1](https://github.com/Patricoaa/ERPGrafico/commit/d6787f14dcd9859d7c63f91cd5dfc563d7a01b25))


### 📚 Documentation

* **audit:** borrador del análisis de tablas de los ClientView ([6db4340](https://github.com/Patricoaa/ERPGrafico/commit/6db43408c88c37fba0b7ba0f9f3c1ff489f7550d))

### [0.4.180](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.179...v0.4.180) (2026-12-11)


### 📚 Documentation

* **agents:** los agentes usan el dev de Oracle; service token para Playwright; salvaguarda de Access en dev-up ([713b72b](https://github.com/Patricoaa/ERPGrafico/commit/713b72be0cafafee1028eaafa449e9533b96fc9f))


### 🐛 Bug Fixes

* **heartbeat:** evitar falsa alarma por SIGPIPE con pipefail al comprobar contenedores ([6374b7e](https://github.com/Patricoaa/ERPGrafico/commit/6374b7e1d69090a5fe2518d3db62b2381fc1ca27))

### [0.4.179](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.178...v0.4.179) (2026-12-11)


### 🚀 Maintenance

* la línea de aviso de producción en staging-status.sh la cubre la PR del latido ([5693991](https://github.com/Patricoaa/ERPGrafico/commit/5693991d3e787b3a2840e42bfc3645db98d2d5ee))


### ✨ Features

* **ops:** /api/health/ para monitores externos y guía de monitoreo de producción ([d4f8ae2](https://github.com/Patricoaa/ERPGrafico/commit/d4f8ae2a0e3132ec604d3bc5740e8ed35e3504dd))
* **ops:** latido de producción hacia Healthchecks.io (erp-heartbeat) ([c0df4a2](https://github.com/Patricoaa/ERPGrafico/commit/c0df4a2e3c0a85091dcd83e84a6b65f37fc721e3))

### [0.4.178](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.177...v0.4.178) (2026-12-11)


### 🐛 Bug Fixes

* **media:** dominio propio para el bucket público de R2 (las imágenes públicas respondían HTTP 400) ([ba35d24](https://github.com/Patricoaa/ERPGrafico/commit/ba35d247443f723e69b076540284c9450c7dce4e))

### [0.4.177](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.176...v0.4.177) (2026-12-11)


### ✨ Features

* **backup:** respaldos cifrados con restic hacia R2, prueba de restauración y restauración guiada ([92b14a2](https://github.com/Patricoaa/ERPGrafico/commit/92b14a2f942509f3ca471db56b3e61b55fe89ec6))

### [0.4.176](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.175...v0.4.176) (2026-12-10)


### ✨ Features

* **deploy:** atajos de shell en las VM (`erp` lista los comandos útiles) ([38efe57](https://github.com/Patricoaa/ERPGrafico/commit/38efe575829dbac6318e557f36bd8327a2dc78eb))

### [0.4.175](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.174...v0.4.175) (2026-12-10)

### [0.4.174](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.173...v0.4.174) (2026-12-10)


### 🐛 Bug Fixes

* **deploy:** bootstrap-vm.sh no depende de `sg` (ausente en Ubuntu 26.04) ([870e7cf](https://github.com/Patricoaa/ERPGrafico/commit/870e7cfbe4dd5f0cfba283dd638d52eda35ab901))


### ✨ Features

* **security:** endurecimiento de producción sin Access y flujo de subida con aprobación ([cce306f](https://github.com/Patricoaa/ERPGrafico/commit/cce306fa739ac24404184afffa05aec17dd609be))

### [0.4.173](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.172...v0.4.173) (2026-12-10)


### 🐛 Bug Fixes

* **ci:** images.yml reintenta la verificación del manifiesto y no cancela a los hermanos ([715fb0e](https://github.com/Patricoaa/ERPGrafico/commit/715fb0e1b57d2633ec51416abeafe8ebed1fa552)), closes [#632](https://github.com/Patricoaa/ERPGrafico/issues/632)

### [0.4.172](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.171...v0.4.172) (2026-12-10)


### ✨ Features

* **deploy:** producción en Oracle (--env prod, frontend -prod, deploy-prod.sh, R2, TUU_ENCRYPTION_KEY) ([c6a4ef1](https://github.com/Patricoaa/ERPGrafico/commit/c6a4ef1c1f3ad539c90ed306b1c5e3c7f2592049))

### [0.4.171](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.170...v0.4.171) (2026-12-10)


### ✨ Features

* **dev:** dev-up.sh comprueba la API y usa --env-file; las plantillas de entorno se prueban arrancando Django ([016f0af](https://github.com/Patricoaa/ERPGrafico/commit/016f0afff559aae9fdb91ba1b13fefbf18b06362))


### 🐛 Bug Fixes

* **dev:** nginx de desarrollo reenvía el WebSocket de Turbopack (/_next/hmr) ([0edd938](https://github.com/Patricoaa/ERPGrafico/commit/0edd938c781772128d2f70191286f0d74836efa2))

### [0.4.170](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.169...v0.4.170) (2026-12-10)


### 🐛 Bug Fixes

* **backend:** DATABASE_URL vacío ya no anula DB_HOST (dev server de Oracle) ([484ff56](https://github.com/Patricoaa/ERPGrafico/commit/484ff568071540f573f2e51e2b628f0bc9d8a09f))

### [0.4.169](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.168...v0.4.169) (2026-12-10)


### ✨ Features

* **dev:** servidor de desarrollo a demanda en la VM de Oracle (dev.imprentapyp.com) ([c1895a5](https://github.com/Patricoaa/ERPGrafico/commit/c1895a5ddbd2028637a3adc763fa7b17bf3c9a43))


### 🐛 Bug Fixes

* **ci:** test del dev server de Oracle sin PyYAML (no está en el entorno del CI) ([cc53442](https://github.com/Patricoaa/ERPGrafico/commit/cc5344246be99455e0d7d8ec958a5fe05406ca5e))

### [0.4.168](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.167...v0.4.168) (2026-12-10)


### 🐛 Bug Fixes

* **deploy:** elegir el último build exitoso sin el filtro status=success de la API ([d99a0d7](https://github.com/Patricoaa/ERPGrafico/commit/d99a0d7420caf3e54c9b8df859d0a062393f65bf))

### [0.4.167](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.166...v0.4.167) (2026-12-10)


### ✨ Features

* **deploy:** staging-status.sh y sección de estado y avisos en el playbook ([cf9c51b](https://github.com/Patricoaa/ERPGrafico/commit/cf9c51ba498f1daa02c865a1b26deef383a80470))


### 🐛 Bug Fixes

* **ci:** quita imports sin usar en tests nuevos (ratchet de ruff) ([1e85d24](https://github.com/Patricoaa/ERPGrafico/commit/1e85d240ac2bff6802bc33062270facffc43a033))

### [0.4.166](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.165...v0.4.166) (2026-12-10)


### 📚 Documentation

* **adr:** ADR-0205 entorno de pruebas en Oracle con imágenes y despliegue por consulta ([d6ece31](https://github.com/Patricoaa/ERPGrafico/commit/d6ece31d7add52d1c38b185da528d495c5e72eaa)), closes [#621](https://github.com/Patricoaa/ERPGrafico/issues/621) [#625](https://github.com/Patricoaa/ERPGrafico/issues/625)

### [0.4.165](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.164...v0.4.165) (2026-12-10)


### 🐛 Bug Fixes

* **deploy:** entrypoint muestra el error real de la base y db lee POSTGRES_* de .env.prod ([#620](https://github.com/Patricoaa/ERPGrafico/issues/620)) ([50d049f](https://github.com/Patricoaa/ERPGrafico/commit/50d049fcddfdbfa43fc29276109d9ee58803db9a))


### ✨ Features

* **deploy:** bootstrap-vm.sh prepara una VM nueva con un solo comando ([aa85466](https://github.com/Patricoaa/ERPGrafico/commit/aa8546634464cb74477b04611aa4ef3e8404e183))

### [0.4.164](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.163...v0.4.164) (2026-12-10)


### 📚 Documentation

* playbook del entorno de pruebas en Oracle y corrección de .env.example ([#620](https://github.com/Patricoaa/ERPGrafico/issues/620)) ([27ceb3d](https://github.com/Patricoaa/ERPGrafico/commit/27ceb3df087c23682e01c077a884f25b2cbf98e6))

### [0.4.163](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.162...v0.4.163) (2026-12-10)

### [0.4.162](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.161...v0.4.162) (2026-12-10)

### [0.4.161](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.160...v0.4.161) (2026-12-09)


### 🐛 Bug Fixes

* **mfg:** ajustes de UI y checkout tras pruebas en navegador ([#402](https://github.com/Patricoaa/ERPGrafico/issues/402)) ([5b83271](https://github.com/Patricoaa/ERPGrafico/commit/5b8327197421108f146b61d28a49f7fac78e1e05))

### [0.4.160](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.159...v0.4.160) (2026-12-09)


### 🐛 Bug Fixes

* **inventory:** annotate reserved qty on product detail to avoid N+1 fallback ([e612cf7](https://github.com/Patricoaa/ERPGrafico/commit/e612cf79ab52b2f2b39fa246dc9f3ff504a50ea6))

### [0.4.159](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.158...v0.4.159) (2026-12-09)


### 🚀 Maintenance

* **demo:** impresiones con variantes y fotocopia fabricable ([#402](https://github.com/Patricoaa/ERPGrafico/issues/402)) ([f46ba74](https://github.com/Patricoaa/ERPGrafico/commit/f46ba747ccd58311b4f3b0878152344126e7b11b))

### [0.4.158](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.157...v0.4.158) (2026-12-09)


### ⚙️ Refactors

* **mfg:** retira banderas antiguas y renombra a allows_immediate_delivery ([#402](https://github.com/Patricoaa/ERPGrafico/issues/402) fase 4) ([8feff2f](https://github.com/Patricoaa/ERPGrafico/commit/8feff2f4a2393c07c764d4973108640c80c3e4e2))

### [0.4.157](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.156...v0.4.157) (2026-12-09)


### ✨ Features

* **mfg:** despacho desde stock y OT de reposición del faltante ([#402](https://github.com/Patricoaa/ERPGrafico/issues/402) fase 3) ([cc9de46](https://github.com/Patricoaa/ERPGrafico/commit/cc9de4608ae923f80734941c6961897625774369))

### [0.4.156](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.155...v0.4.156) (2026-12-09)


### ✨ Features

* **mfg:** ficha «Permite entrega inmediata» y etapas por defecto en la línea ([#402](https://github.com/Patricoaa/ERPGrafico/issues/402) fase 2) ([283365e](https://github.com/Patricoaa/ERPGrafico/commit/283365e1bb83fa9e61904b533b98f8e08487beba))

### [0.4.155](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.154...v0.4.155) (2026-12-09)


### ✨ Features

* **sales:** modo de cumplimiento por línea de venta (ADR-0204, [#402](https://github.com/Patricoaa/ERPGrafico/issues/402) fase 1) ([f151c61](https://github.com/Patricoaa/ERPGrafico/commit/f151c611d051a0926910a4cde492c25163dea8cc))

### [0.4.154](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.153...v0.4.154) (2026-12-09)


### 🐛 Bug Fixes

* **manufacturing:** un fabricable es Express o Avanzado ([#402](https://github.com/Patricoaa/ERPGrafico/issues/402), fase 0) ([6f47e94](https://github.com/Patricoaa/ERPGrafico/commit/6f47e94b45096dcdf1abc644ec53e8fad42dde85))

### [0.4.153](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.152...v0.4.153) (2026-12-09)


### ✨ Features

* **core:** stock y cartolas en la auditoría de integridad ([#488](https://github.com/Patricoaa/ERPGrafico/issues/488)) ([a909b42](https://github.com/Patricoaa/ERPGrafico/commit/a909b42fa95d511b46dfe54a5d3c884e63cdd12e))

### [0.4.152](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.151...v0.4.152) (2026-12-09)


### ✨ Features

* **core:** reglas D1 de totales de documentos emitidos en la auditoría ([#488](https://github.com/Patricoaa/ERPGrafico/issues/488)) ([ce75b44](https://github.com/Patricoaa/ERPGrafico/commit/ce75b44563b172ad14c279bc9ac12a40e9e71207))

### [0.4.151](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.150...v0.4.151) (2026-12-09)


### 🐛 Bug Fixes

* **accounting:** la vista previa de cierre de ejercicio usa Decimal en montos ([#577](https://github.com/Patricoaa/ERPGrafico/issues/577)) ([3d9d702](https://github.com/Patricoaa/ERPGrafico/commit/3d9d7027092b4bccadbb7f7760c8f3adced3cf90))

### [0.4.150](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.149...v0.4.150) (2026-12-09)


### 🐛 Bug Fixes

* **pos:** vender o cobrar en una caja exige pertenecer a ella ([#578](https://github.com/Patricoaa/ERPGrafico/issues/578)) ([afeb993](https://github.com/Patricoaa/ERPGrafico/commit/afeb993713d2f5097b38b1772c1e7d63b42070bb))

### [0.4.149](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.148...v0.4.149) (2026-12-09)


### 🐛 Bug Fixes

* **pos:** avisar y bloquear la caja cuando la cuenta no tiene permiso ([#579](https://github.com/Patricoaa/ERPGrafico/issues/579)) ([4da2001](https://github.com/Patricoaa/ERPGrafico/commit/4da20011fc99f573bcdcd5bf40cc63134d4b93e6))

### [0.4.148](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.147...v0.4.148) (2026-12-09)


### 🐛 Bug Fixes

* **rbac:** precisa motivos de excepciones; precios exigen view_product y mencionables exige target ([#580](https://github.com/Patricoaa/ERPGrafico/issues/580)) ([ee931fa](https://github.com/Patricoaa/ERPGrafico/commit/ee931fa67e34fff1bccfd4f4d73dca63e84069d1))


### 💅 Styling

* **sales:** ordena imports de pricing_views ([#580](https://github.com/Patricoaa/ERPGrafico/issues/580)) ([519fc17](https://github.com/Patricoaa/ERPGrafico/commit/519fc170ed51b2b2fc6d3a347938f544bfa9f7ad))

### [0.4.147](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.146...v0.4.147) (2026-12-09)


### ✨ Features

* **accounting:** los apuntes de un asiento publicado son inmutables ([#600](https://github.com/Patricoaa/ERPGrafico/issues/600)) ([5a9fdc2](https://github.com/Patricoaa/ERPGrafico/commit/5a9fdc224cdd5ead52325a1a981fb6a1fbbb7cf1))

### [0.4.146](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.145...v0.4.146) (2026-12-09)


### 🚀 Maintenance

* **core:** remove unused background jobs wiring ([799bedc](https://github.com/Patricoaa/ERPGrafico/commit/799bedcc66b6c5175e47376f23ad9a8b0c4ed826))


### 🐛 Bug Fixes

* remove stale backgroundjob registry refs and unused import ([45fc136](https://github.com/Patricoaa/ERPGrafico/commit/45fc136a36aeb2f4276543b54525200ec745264e))


### 📚 Documentation

* update job playbooks after BackgroundJob removal ([3cbe51f](https://github.com/Patricoaa/ERPGrafico/commit/3cbe51f65926dc9f2177072c16c695655e78eb11))

### [0.4.145](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.144...v0.4.145) (2026-12-09)


### 📚 Documentation

* diseño y plan de integridad de asientos ([#486](https://github.com/Patricoaa/ERPGrafico/issues/486)) ([e63c7f6](https://github.com/Patricoaa/ERPGrafico/commit/e63c7f6f87eed050e8fda7f7b726c13eb5292d4c))


### 🧪 Testing

* publica asientos válidos en los 9 tests que quedaban ([#486](https://github.com/Patricoaa/ERPGrafico/issues/486)) ([a189bd3](https://github.com/Patricoaa/ERPGrafico/commit/a189bd3a2e63081a9a1867f23e4d3d5f2a36d204))
* retira la lista de tests con asientos inválidos ([#486](https://github.com/Patricoaa/ERPGrafico/issues/486)) ([3893f29](https://github.com/Patricoaa/ERPGrafico/commit/3893f29de397dde4277f40c82a44cb5f975d7437))


### 🐛 Bug Fixes

* **accounting:** post_entry exige dos apuntes y la carga publica por esa vía ([#600](https://github.com/Patricoaa/ERPGrafico/issues/600)) ([08b8138](https://github.com/Patricoaa/ERPGrafico/commit/08b8138296d35367d1a613c2416d43ad2ef3379d))
* **core:** frenos a la carga y purga de datos de demostración ([#599](https://github.com/Patricoaa/ERPGrafico/issues/599)) ([f092670](https://github.com/Patricoaa/ERPGrafico/commit/f092670061ee0720aa47913b481cb9dc3ed86892))

### [0.4.144](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.143...v0.4.144) (2026-12-09)


### ✨ Features

* **settings:** mismas columnas para las API keys de SimpleAPI y TUU ([da02c3f](https://github.com/Patricoaa/ERPGrafico/commit/da02c3fb621f9cc7cfee5d399a2522693934db8e))

### [0.4.143](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.142...v0.4.143) (2026-12-09)


### 🧪 Testing

* publica asientos válidos en los datos de prueba ([#486](https://github.com/Patricoaa/ERPGrafico/issues/486)) ([b7ef5b0](https://github.com/Patricoaa/ERPGrafico/commit/b7ef5b0af0d261b99c59a440a007a804fbdceaf5))

### [0.4.142](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.141...v0.4.142) (2026-12-09)


### ✨ Features

* **settings:** administrar las API keys de TUU en su pantalla ([f09c0cc](https://github.com/Patricoaa/ERPGrafico/commit/f09c0cc69f9445d535129be845facf2395fe009b))
* **settings:** datos para administrar API keys de TUU ([8a2f9f1](https://github.com/Patricoaa/ERPGrafico/commit/8a2f9f1d72175fa72f70172a3706f7dde5e871f4))
* **settings:** sección Integraciones en Configuración Global ([9097c1f](https://github.com/Patricoaa/ERPGrafico/commit/9097c1fd10db3d0aedbcc235e17029f164207246))
* **treasury:** acción para quitar la API key de un proveedor de terminal ([fda4cfe](https://github.com/Patricoaa/ERPGrafico/commit/fda4cfea20b974693ae1ab81217fb2f5eb7121f3))


### 🐛 Bug Fixes

* **treasury:** los estados vacíos apuntan a Integraciones → TUU ([8d03e9e](https://github.com/Patricoaa/ERPGrafico/commit/8d03e9ef0df48f65a7cbbb6e19507625aff2f0fb))


### 📚 Documentation

* **adr:** quién llega a Integraciones desde el menú (ADR-0198) ([8357509](https://github.com/Patricoaa/ERPGrafico/commit/83575095d9534e669ff760e59d6ad4f4570660f8))


### ⚙️ Refactors

* **accounting:** el Cuadre tiene su propia sección de ajustes ([8fbae0b](https://github.com/Patricoaa/ERPGrafico/commit/8fbae0b189f586f1858de797d04a89f4da51ea13))
* **settings:** retirar las rutas antiguas de configuración ([40d46ff](https://github.com/Patricoaa/ERPGrafico/commit/40d46ff2b4b2dff3e24e489b178cfa7515a8e960))
* **treasury:** la API key deja el drawer del proveedor ([338c7ef](https://github.com/Patricoaa/ERPGrafico/commit/338c7efe38cd24f14cc891f0d410632cda03db8f))

### [0.4.141](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.140...v0.4.141) (2026-12-08)


### 🐛 Bug Fixes

* **core:** la bitácora exige permiso y no hace consultas por fila ([#581](https://github.com/Patricoaa/ERPGrafico/issues/581)) ([d00224d](https://github.com/Patricoaa/ERPGrafico/commit/d00224d09aeda3a71d56bfa6dcb64a19a19145d5))

### [0.4.140](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.139...v0.4.140) (2026-12-08)


### 🐛 Bug Fixes

* **treasury:** el listado de sesiones de caja no hace consultas por fila ([#592](https://github.com/Patricoaa/ERPGrafico/issues/592)) ([d3d6c61](https://github.com/Patricoaa/ERPGrafico/commit/d3d6c6162d0568d7be507f48ebafeb0fd0772484))

### [0.4.139](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.138...v0.4.139) (2026-12-08)


### 🐛 Bug Fixes

* **pos:** quien se une a una caja hereda el modo de quien la abrió ([#590](https://github.com/Patricoaa/ERPGrafico/issues/590)) ([aa16f81](https://github.com/Patricoaa/ERPGrafico/commit/aa16f81e14acbfccf4c7df36f2d3000a23a6def5))

### [0.4.138](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.137...v0.4.138) (2026-12-08)


### 🚀 Maintenance

* **rbac:** retira treasury.close_possession; cerrar caja es por autoría ([#576](https://github.com/Patricoaa/ERPGrafico/issues/576)) ([dfc73d4](https://github.com/Patricoaa/ERPGrafico/commit/dfc73d4b57048f6c390218864efef4e62ada1ad9))

### [0.4.137](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.136...v0.4.137) (2026-12-08)


### 🐛 Bug Fixes

* **pos:** quien abrió una caja multiusuario puede identificarse para cerrarla ([#576](https://github.com/Patricoaa/ERPGrafico/issues/576)) ([7d4f935](https://github.com/Patricoaa/ERPGrafico/commit/7d4f9357809cfbd1ff329b5d3b04062ba4ebffcb))

### [0.4.136](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.135...v0.4.136) (2026-12-08)


### 🐛 Bug Fixes

* **sales,billing:** restringe devoluciones a productos con stock ([#423](https://github.com/Patricoaa/ERPGrafico/issues/423)) ([5a18980](https://github.com/Patricoaa/ERPGrafico/commit/5a18980f977ab43ddaca60cfd2fcb687cafe1656))


### 🧪 Testing

* **billing:** acorta números de documento en prueba [#423](https://github.com/Patricoaa/ERPGrafico/issues/423) para PostgreSQL ([71f76ca](https://github.com/Patricoaa/ERPGrafico/commit/71f76ca6730b755b3f75bfacf5d48336f40f51cb))

### [0.4.135](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.134...v0.4.135) (2026-12-08)


### 🐛 Bug Fixes

* **core:** cierra el reloj de depuración a dev, superusuario y build de pruebas ([017e9dd](https://github.com/Patricoaa/ERPGrafico/commit/017e9dd1b847520f86e2ccc928c39859fd49212b))

### [0.4.134](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.133...v0.4.134) (2026-12-08)


### 🐛 Bug Fixes

* **treasury:** leer sesiones de caja exige permiso ([#575](https://github.com/Patricoaa/ERPGrafico/issues/575)) ([0207fac](https://github.com/Patricoaa/ERPGrafico/commit/0207facd1ff0a6ea3f5f184b7527aece9a0f0e31))

### [0.4.133](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.132...v0.4.133) (2026-12-08)


### 🧪 Testing

* **core:** cada listado declara su prueba de consultas o queda pendiente ([7cf65f6](https://github.com/Patricoaa/ERPGrafico/commit/7cf65f6d374c5573d67d293173b22b1f5c7e688b)), closes [#490](https://github.com/Patricoaa/ERPGrafico/issues/490)


### 🚀 Maintenance

* **lint:** @/lib/api solo desde la capa de datos ([42c07bf](https://github.com/Patricoaa/ERPGrafico/commit/42c07bfc7c1519762fcf75a588a9f69ef32e7b5c)), closes [#490](https://github.com/Patricoaa/ERPGrafico/issues/490)


### ⚙️ Refactors

* **ui:** quita el sufijo FormDrawer y lo prohíbe ([cdd8cf3](https://github.com/Patricoaa/ERPGrafico/commit/cdd8cf3ec2dc4e1bd59bac308b16a5efbdc45b74)), closes [#490](https://github.com/Patricoaa/ERPGrafico/issues/490)


### 📚 Documentation

* **governance:** G11, G31, G43 y G47 quedan verificadas ([397d54e](https://github.com/Patricoaa/ERPGrafico/commit/397d54e6c7e6c496e4a242b40130150c554df4e1)), closes [#490](https://github.com/Patricoaa/ERPGrafico/issues/490)


### 🐛 Bug Fixes

* **governance:** cierra los huecos de los controles que halló la revisión ([d08e222](https://github.com/Patricoaa/ERPGrafico/commit/d08e222f6460ee3b6ffa3e39e1094e3a97358a07)), closes [#490](https://github.com/Patricoaa/ERPGrafico/issues/490)

### [0.4.132](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.131...v0.4.132) (2026-12-08)


### 🐛 Bug Fixes

* **treasury:** las sesiones de caja no admiten escritura genérica ([9c579ca](https://github.com/Patricoaa/ERPGrafico/commit/9c579caf5279172f2505386c7a496566013f519d))
* **treasury:** operar la caja exige permiso y las excepciones se declaran ([752c4d9](https://github.com/Patricoaa/ERPGrafico/commit/752c4d941c5fc002694b236b60a280df00d128ee)), closes [#490](https://github.com/Patricoaa/ERPGrafico/issues/490)


### 🧪 Testing

* **core:** el control de permisos ve las escrituras abiertas sin modelo ([afa1bd3](https://github.com/Patricoaa/ERPGrafico/commit/afa1bd35bd0975c1fabf7a9c5632d580f48d2d06)), closes [#490](https://github.com/Patricoaa/ERPGrafico/issues/490)


### 📚 Documentation

* **core:** enlaza los pendientes de permisos con sus issues ([3fb312f](https://github.com/Patricoaa/ERPGrafico/commit/3fb312fe18fee072669552b5263a21b3c1b747ed)), closes [#490](https://github.com/Patricoaa/ERPGrafico/issues/490)
* **governance:** diseño de controles para reglas sin verificar ([#490](https://github.com/Patricoaa/ERPGrafico/issues/490)) ([854f54c](https://github.com/Patricoaa/ERPGrafico/commit/854f54cb5da8dbdd6ecf79a5f6f641a8eb0d5e23))
* **governance:** plan de implementación de los controles ([#490](https://github.com/Patricoaa/ERPGrafico/issues/490)) ([5b1a627](https://github.com/Patricoaa/ERPGrafico/commit/5b1a6276f196bc2d3cc9f840864f7bdc0cfee4a9))

### [0.4.131](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.130...v0.4.131) (2026-12-08)


### 🐛 Bug Fixes

* **core:** numera los documentos con un contador bloqueado ([9db8360](https://github.com/Patricoaa/ERPGrafico/commit/9db8360296c0e6f29a7c9d099165d01aff830b68)), closes [#573](https://github.com/Patricoaa/ERPGrafico/issues/573)

### [0.4.130](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.129...v0.4.130) (2026-12-08)


### ⚙️ Refactors

* **accounting:** quita el código muerto de cancelación con asiento ([a7b0b0e](https://github.com/Patricoaa/ERPGrafico/commit/a7b0b0e15b05ee04c0007689d0acaab43b0d6640)), closes [#571](https://github.com/Patricoaa/ERPGrafico/issues/571)

### [0.4.129](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.128...v0.4.129) (2026-12-08)


### 🐛 Bug Fixes

* **accounting:** numera los asientos con bloqueo y sin huecos ([1f04309](https://github.com/Patricoaa/ERPGrafico/commit/1f04309669a12209b06203699614d32406b7c708)), closes [#566](https://github.com/Patricoaa/ERPGrafico/issues/566)

### [0.4.128](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.127...v0.4.128) (2026-12-08)


### 🐛 Bug Fixes

* **accounting:** la base rechaza apuntes negativos o con debe y haber a la vez ([84c39e8](https://github.com/Patricoaa/ERPGrafico/commit/84c39e88df1e4288a4f512a6568ffa3784b398ce)), closes [#561](https://github.com/Patricoaa/ERPGrafico/issues/561)

### [0.4.127](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.126...v0.4.127) (2026-12-08)


### 🐛 Bug Fixes

* **accounting:** dos castigos simultáneos no duplican la misma deuda ([0bde66d](https://github.com/Patricoaa/ERPGrafico/commit/0bde66dfe53767565ffe38c0cabb7c7c01e8bf09)), closes [#561](https://github.com/Patricoaa/ERPGrafico/issues/561)
* **accounting:** envía la Idempotency-Key al crear un asiento manual ([477f02e](https://github.com/Patricoaa/ERPGrafico/commit/477f02ebc25a3d7c988a4966f279263a8f43dd2c))
* **accounting:** valida en el servidor el alta y la edición manual de asientos ([0f6df59](https://github.com/Patricoaa/ERPGrafico/commit/0f6df59e7d2a7f75691d66484a073b7125bc62f0)), closes [#561](https://github.com/Patricoaa/ERPGrafico/issues/561)

### [0.4.126](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.125...v0.4.126) (2026-12-08)


### ⚙️ Refactors

* **accounting:** publica con post_entry el capital de socios, la distribución y la nómina ([493479f](https://github.com/Patricoaa/ERPGrafico/commit/493479f73d2d4d68b8d6655601bd4e69dc550e50)), closes [#487](https://github.com/Patricoaa/ERPGrafico/issues/487)

### [0.4.125](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.124...v0.4.125) (2026-12-07)


### ⚙️ Refactors

* **accounting:** publica con post_entry los castigos, la recuperación y los ajustes de stock ([e083450](https://github.com/Patricoaa/ERPGrafico/commit/e0834505fb719eb4d05856cccbf694cedcbea3c3)), closes [#487](https://github.com/Patricoaa/ERPGrafico/issues/487)

### [0.4.124](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.123...v0.4.124) (2026-12-07)

### [0.4.123](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.122...v0.4.123) (2026-12-07)


### 🐛 Bug Fixes

* **tax:** el asiento del F29 cuadra y se publica con post_entry ([f41ea89](https://github.com/Patricoaa/ERPGrafico/commit/f41ea8989698637482febe11f5cb872d0e1b4132)), closes [#487](https://github.com/Patricoaa/ERPGrafico/issues/487)

### [0.4.122](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.121...v0.4.122) (2026-12-07)


### 🐛 Bug Fixes

* **pos:** bloqueo y reconexion de la sincronizacion de borradores ([#553](https://github.com/Patricoaa/ERPGrafico/issues/553)) ([408dd80](https://github.com/Patricoaa/ERPGrafico/commit/408dd8078b671f9bd1c13cdb9e17eaf850fd5c6f))

### [0.4.121](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.120...v0.4.121) (2026-12-07)


### ✨ Features

* make employee start_date mandatory and format salary with MoneyDisplay ([8d0f5db](https://github.com/Patricoaa/ERPGrafico/commit/8d0f5dbbb9feef8138cad16bfa4092b29d16e857))


### 🐛 Bug Fixes

* **hr:** fecha de ingreso obligatoria sin romper el sueldo ni las ordenes de trabajo ([c7c7965](https://github.com/Patricoaa/ERPGrafico/commit/c7c796523939b07305e60af4fc9b483bf9c0516e))

### [0.4.120](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.119...v0.4.120) (2026-12-07)


### 🚀 Maintenance

* **deps:** Bump the npm-minor-patch group across 1 directory with 13 updates ([620b715](https://github.com/Patricoaa/ERPGrafico/commit/620b715bde511321f8a15df2abb5399e067a9306))
* **deps:** bump the pip-minor-patch group across 1 directory with 6 updates ([29bba37](https://github.com/Patricoaa/ERPGrafico/commit/29bba3798f008a6dd71cdfa896e4901eb229850a))

### [0.4.119](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.118...v0.4.119) (2026-12-07)


### 🚀 Maintenance

* **lint:** cierre en cero advertencias (ADR-0185, [#495](https://github.com/Patricoaa/ERPGrafico/issues/495)) ([8997a85](https://github.com/Patricoaa/ERPGrafico/commit/8997a85f64e2e4f6ba5c8909b24c046120a94619)), closes [#556](https://github.com/Patricoaa/ERPGrafico/issues/556)

### [0.4.118](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.117...v0.4.118) (2026-12-07)


### 🚀 Maintenance

* **lint:** reglas menores a cero ([#495](https://github.com/Patricoaa/ERPGrafico/issues/495), fase 2) ([b479ba7](https://github.com/Patricoaa/ERPGrafico/commit/b479ba74272410db298733aaaa11d97c62aed900))

### [0.4.117](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.116...v0.4.117) (2026-12-07)


### 🐛 Bug Fixes

* **drawers:** cierra residuos de cuerpo, grilla y doble padding ([#441](https://github.com/Patricoaa/ERPGrafico/issues/441)) ([d1b9cef](https://github.com/Patricoaa/ERPGrafico/commit/d1b9cef34f4f3c91e435dfd8d1dc83697f5e7c7b))


### ⚙️ Refactors

* **hr:** unifica ficha y switches semanticos en EmployeeDrawer ([#441](https://github.com/Patricoaa/ERPGrafico/issues/441)) ([bf27939](https://github.com/Patricoaa/ERPGrafico/commit/bf279395c23d9c2f590fc27af209678a7865f181))

### [0.4.116](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.115...v0.4.116) (2026-12-07)


### 🚀 Maintenance

* **orders:** disable view tab counts on sales and purchasing orders ([a117c75](https://github.com/Patricoaa/ERPGrafico/commit/a117c757ecf6106781ad7a19d411baf1e6ea7ed3))


### 🐛 Bug Fixes

* **pos:** exhaustive-deps del POS a cero, con dos fallos reales ([#495](https://github.com/Patricoaa/ERPGrafico/issues/495), fase 3c) ([5a739ef](https://github.com/Patricoaa/ERPGrafico/commit/5a739ef02a206585c6d3a633ab7299acfe44a4a0))


### ⚙️ Refactors

* **ui:** variante unstyled de Button y retiro de <button> nativos (ADR-0184, [#495](https://github.com/Patricoaa/ERPGrafico/issues/495)) ([bdf9368](https://github.com/Patricoaa/ERPGrafico/commit/bdf936828616818d4b5e8359dc45a67b49101aaf))

### [0.4.115](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.114...v0.4.115) (2026-12-07)


### 🚀 Maintenance

* **lint:** exhaustive-deps en efectos fuera del POS ([#495](https://github.com/Patricoaa/ERPGrafico/issues/495), fase 3b) ([1e34036](https://github.com/Patricoaa/ERPGrafico/commit/1e34036bea780740c2f3748e5e9777bc3c207410))

### [0.4.114](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.113...v0.4.114) (2026-12-07)


### ⚙️ Refactors

* **ui:** unify module layouts and outer page padding (ADR-0183) ([9141a65](https://github.com/Patricoaa/ERPGrafico/commit/9141a6573db1a17d76f1e3618da4eb2f57c22ae3))

### [0.4.113](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.112...v0.4.113) (2026-12-07)


### 🚀 Maintenance

* **lint:** fusiona master; no-unsafe a 0 y retira su allowlist ([#495](https://github.com/Patricoaa/ERPGrafico/issues/495)) ([af548de](https://github.com/Patricoaa/ERPGrafico/commit/af548de3142043c9781f1d35032ea2863c396024)), closes [#543](https://github.com/Patricoaa/ERPGrafico/issues/543) [#544](https://github.com/Patricoaa/ERPGrafico/issues/544)
* **lint:** no-unsafe del resto de carpetas a 0 ([#495](https://github.com/Patricoaa/ERPGrafico/issues/495), fase 4) ([bfbf247](https://github.com/Patricoaa/ERPGrafico/commit/bfbf247a83821d65e1171442a2edeac7a32f99c6))

### [0.4.112](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.111...v0.4.112) (2026-12-07)


### 🚀 Maintenance

* **lint:** exhaustive-deps de bajo riesgo ([#495](https://github.com/Patricoaa/ERPGrafico/issues/495), fase 3a) ([5481095](https://github.com/Patricoaa/ERPGrafico/commit/548109555ae695e25b7cee68b893bfb93a740637))

### [0.4.111](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.110...v0.4.111) (2026-12-07)


### 🚀 Maintenance

* **lint:** no-unsafe de workflow y credits a 0; borra script sin uso ([#495](https://github.com/Patricoaa/ERPGrafico/issues/495), fase 4) ([daa10a1](https://github.com/Patricoaa/ERPGrafico/commit/daa10a1df2d9771a281641e736a7a0a786b20409))

### [0.4.110](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.109...v0.4.110) (2026-12-07)


### 🚀 Maintenance

* **deps:** Dependabot ignora mayores de next, react, tailwind, zod y DRF ([a659b32](https://github.com/Patricoaa/ERPGrafico/commit/a659b32f1e78632e7d350e2868233d3f66017e40))
* **lint:** no-unsafe y non-null de treasury a 0 ([#495](https://github.com/Patricoaa/ERPGrafico/issues/495), fase 4) ([fde9b71](https://github.com/Patricoaa/ERPGrafico/commit/fde9b71a7ef99b25d54c5271c5c73bc6684041cc))

### [0.4.109](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.108...v0.4.109) (2026-12-07)


### 🚀 Maintenance

* **lint:** no-unsafe de features/hr a 0 ([#495](https://github.com/Patricoaa/ERPGrafico/issues/495), fase 4) ([bc02c11](https://github.com/Patricoaa/ERPGrafico/commit/bc02c11d5b3f108dabe4d4e024e92c6a20955157))

### [0.4.108](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.107...v0.4.108) (2026-12-07)


### 🚀 Maintenance

* **lint:** no-unsafe de features/pos a 0 ([#495](https://github.com/Patricoaa/ERPGrafico/issues/495), fase 4) ([7321b0f](https://github.com/Patricoaa/ERPGrafico/commit/7321b0f62112f29fd1ac7b91a37ee486980adb19))

### [0.4.107](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.106...v0.4.107) (2026-12-07)


### 🚀 Maintenance

* **lint:** no-unsafe de features/orders a 0 ([#495](https://github.com/Patricoaa/ERPGrafico/issues/495), fase 4) ([1cc71f2](https://github.com/Patricoaa/ERPGrafico/commit/1cc71f2dbf4d7992804c80d6446743165399c2c2))

### [0.4.106](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.105...v0.4.106) (2026-12-07)


### 🚀 Maintenance

* **lint:** no-unsafe de features/production a 0 ([#495](https://github.com/Patricoaa/ERPGrafico/issues/495), fase 4) ([4f20be5](https://github.com/Patricoaa/ERPGrafico/commit/4f20be5e6553cee3191b75883bf7c19c0401aac0))

### [0.4.105](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.104...v0.4.105) (2026-12-07)


### 🚀 Maintenance

* **lint:** sufijos semánticos sin surface, ADR-0182 ([#495](https://github.com/Patricoaa/ERPGrafico/issues/495), fase 2c) ([b3b2228](https://github.com/Patricoaa/ERPGrafico/commit/b3b222837ebd7bb3e96b31aab54d593c7287634d))

### [0.4.104](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.103...v0.4.104) (2026-12-07)


### 🐛 Bug Fixes

* **lint:** naming/component-suffix ignora exports en lowerCamelCase ([#495](https://github.com/Patricoaa/ERPGrafico/issues/495), fase 2a) ([e7e5fb7](https://github.com/Patricoaa/ERPGrafico/commit/e7e5fb7ba2003cd66a5674a70e15d69a5f0a271f))


### 🚀 Maintenance

* **lint:** regenerar baseline tras fusionar [#527](https://github.com/Patricoaa/ERPGrafico/issues/527) (430) ([ce737e2](https://github.com/Patricoaa/ERPGrafico/commit/ce737e292225c2dbeac9f18aaf3d841ff98725ee))
* **lint:** sin <button> nativos en tests; regla tipada ([#495](https://github.com/Patricoaa/ERPGrafico/issues/495), fase 2b) ([d887d91](https://github.com/Patricoaa/ERPGrafico/commit/d887d91e494696325b2d93a6ba2aca6b31332f08))

### [0.4.103](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.102...v0.4.103) (2026-12-07)


### 🚀 Maintenance

* **lint:** consistent-type-imports a 0 ([#495](https://github.com/Patricoaa/ERPGrafico/issues/495), fase 1a) ([b8f0861](https://github.com/Patricoaa/ERPGrafico/commit/b8f0861f4c9032cdc53eb5e06091f65baa4e42ba))
* **lint:** no-unused-vars a 0 ([#495](https://github.com/Patricoaa/ERPGrafico/issues/495), fase 1b) ([ae791af](https://github.com/Patricoaa/ERPGrafico/commit/ae791af483c6e73c6c7103d42b92304f6c9508d2))

### [0.4.102](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.101...v0.4.102) (2026-12-07)


### 🚀 Maintenance

* **lint:** trinquete global de advertencias por regla y carpeta ([#495](https://github.com/Patricoaa/ERPGrafico/issues/495)) ([998c21b](https://github.com/Patricoaa/ERPGrafico/commit/998c21b6a6c9ff420f03f581f1c576998a8ecd50))

### [0.4.101](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.100...v0.4.101) (2026-12-06)


### ⚙️ Refactors

* **frontend:** el trinquete de ciclos pasa a una sola aserción de cero ciclos (F6 de [#496](https://github.com/Patricoaa/ERPGrafico/issues/496)) ([80ec4f6](https://github.com/Patricoaa/ERPGrafico/commit/80ec4f6b7a84a915812d1113d4c55b05b22de3a0))

### [0.4.100](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.99...v0.4.100) (2026-12-06)


### ⚙️ Refactors

* **frontend:** treasury deja de importar finance en ejecución ([#496](https://github.com/Patricoaa/ERPGrafico/issues/496)) ([f148aa0](https://github.com/Patricoaa/ERPGrafico/commit/f148aa0bdcad2326b6d4973592b45ca23898bcca))

### [0.4.99](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.98...v0.4.99) (2026-12-06)


### ⚙️ Refactors

* **frontend:** LoanDisburseDrawer lee la configuración contable con un hook propio ([#496](https://github.com/Patricoaa/ERPGrafico/issues/496)) ([769f0c4](https://github.com/Patricoaa/ERPGrafico/commit/769f0c485c14366f02bb5a77cdcbaa8aa763637a))

### [0.4.98](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.97...v0.4.98) (2026-12-06)


### ⚙️ Refactors

* **frontend:** treasury-resto deja de importar contra el orden de features (F4 de [#496](https://github.com/Patricoaa/ERPGrafico/issues/496)) ([37a25ea](https://github.com/Patricoaa/ERPGrafico/commit/37a25ea9aa046a532bf38d60920935a6c974ca50))

### [0.4.97](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.96...v0.4.97) (2026-12-06)


### ⚙️ Refactors

* **frontend:** production deja de importar contra el orden de features (F4 de [#496](https://github.com/Patricoaa/ERPGrafico/issues/496)) ([0c55d53](https://github.com/Patricoaa/ERPGrafico/commit/0c55d53f80b14f31037ce16373a2e954e54395b9))

### [0.4.96](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.95...v0.4.96) (2026-12-06)


### ⚙️ Refactors

* **frontend:** documents deja de importar contra el orden de features (F4 de [#496](https://github.com/Patricoaa/ERPGrafico/issues/496)) ([5d0d87c](https://github.com/Patricoaa/ERPGrafico/commit/5d0d87cde1ee3269ac4e383aafb32addd43d8363))

### [0.4.95](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.94...v0.4.95) (2026-12-06)


### ⚙️ Refactors

* **frontend:** tax deja de importar contra el orden de features (F4 de [#496](https://github.com/Patricoaa/ERPGrafico/issues/496)) ([9dd4a83](https://github.com/Patricoaa/ERPGrafico/commit/9dd4a83865cd7731ed698e95e339798ccbae1980))

### [0.4.94](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.93...v0.4.94) (2026-12-06)


### ⚙️ Refactors

* **frontend:** sales deja de importar contra el orden de features (F4 de [#496](https://github.com/Patricoaa/ERPGrafico/issues/496)) ([6b4e118](https://github.com/Patricoaa/ERPGrafico/commit/6b4e118cdd4a6b9badfc7034c9a82dc27ac96a76))

### [0.4.93](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.92...v0.4.93) (2026-12-06)


### ⚙️ Refactors

* **frontend:** settings deja de importar contra el orden de features (F4 de [#496](https://github.com/Patricoaa/ERPGrafico/issues/496)) ([6301c28](https://github.com/Patricoaa/ERPGrafico/commit/6301c28893e141d1a669032c2011fbb8fb91d287))

### [0.4.92](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.91...v0.4.92) (2026-12-06)


### ⚙️ Refactors

* **frontend:** inventory deja de importar contra el orden de features (F4 de [#496](https://github.com/Patricoaa/ERPGrafico/issues/496)) ([9638784](https://github.com/Patricoaa/ERPGrafico/commit/9638784783a9fdbdc11e91b0887d7b353068fe6f))


### 🐛 Bug Fixes

* **frontend:** tipa la respuesta de useBOMs en inventory ([#496](https://github.com/Patricoaa/ERPGrafico/issues/496)) ([ba39c18](https://github.com/Patricoaa/ERPGrafico/commit/ba39c18ed51e57cccfa63a154624cac9bf3f68b7))


### 🧪 Testing

* **frontend:** la lista de no-unsafe ya no incluye useBOMs de production ([#496](https://github.com/Patricoaa/ERPGrafico/issues/496)) ([75c087b](https://github.com/Patricoaa/ERPGrafico/commit/75c087b4b0500a512cdd38d601de97cd9884d1c2))

### [0.4.91](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.90...v0.4.91) (2026-12-06)


### ⚙️ Refactors

* **frontend:** billing deja de importar contra el orden de features (F4 de [#496](https://github.com/Patricoaa/ERPGrafico/issues/496)) ([f84938c](https://github.com/Patricoaa/ERPGrafico/commit/f84938cc4913115dc79b5166becaecdcf4633d21))

### [0.4.90](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.89...v0.4.90) (2026-12-06)


### ⚙️ Refactors

* **frontend:** treasury deja de importar contra el orden de features (F4 de [#496](https://github.com/Patricoaa/ERPGrafico/issues/496)) ([9a267b6](https://github.com/Patricoaa/ERPGrafico/commit/9a267b6163cd5934fb7f3031091b74d8013943d2))

### [0.4.89](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.88...v0.4.89) (2026-12-06)


### ⚙️ Refactors

* **frontend:** shared deja de importar selectors y se cortan cuatro ciclos de ejecución ([#496](https://github.com/Patricoaa/ERPGrafico/issues/496)) ([2e2b8a3](https://github.com/Patricoaa/ERPGrafico/commit/2e2b8a32f558373339e133835a21c19f4de772af))


### 🧪 Testing

* **frontend:** contratos y listas siguen a los archivos movidos ([#496](https://github.com/Patricoaa/ERPGrafico/issues/496)) ([4663c0e](https://github.com/Patricoaa/ERPGrafico/commit/4663c0e4673cbf4a9c6ff2f7844da643c55d3716))


### 📚 Documentation

* la ruta citada de AccountingLinesTable sigue al archivo movido ([#496](https://github.com/Patricoaa/ERPGrafico/issues/496)) ([0133a20](https://github.com/Patricoaa/ERPGrafico/commit/0133a206dfc31bb4b9b0a325825e804d9b4d7827))

### [0.4.88](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.87...v0.4.88) (2026-12-06)


### ⚙️ Refactors

* **frontend:** hr deja de importar contra el orden de features (F4 de [#496](https://github.com/Patricoaa/ERPGrafico/issues/496)) ([b98b59b](https://github.com/Patricoaa/ERPGrafico/commit/b98b59b4c4504ddc9a9ad1149beacb4be3c11e52))

### [0.4.87](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.86...v0.4.87) (2026-12-06)


### ⚙️ Refactors

* **frontend:** purchasing deja de importar contra el orden de features (F4 de [#496](https://github.com/Patricoaa/ERPGrafico/issues/496)) ([40ea1f6](https://github.com/Patricoaa/ERPGrafico/commit/40ea1f68f2888cac1d951d7f4d95c1362d4742a0))

### [0.4.86](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.85...v0.4.86) (2026-12-06)


### ⚙️ Refactors

* **frontend:** accounting carga bajo demanda lo que va contra el orden de features (F4 de [#496](https://github.com/Patricoaa/ERPGrafico/issues/496)) ([7755190](https://github.com/Patricoaa/ERPGrafico/commit/7755190eac8007cc3e4e917f7704b54646418a58))

### [0.4.85](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.84...v0.4.85) (2026-12-06)


### ⚙️ Refactors

* **frontend:** orden de features con 35 imports en contra en vez de 61 (F4 de [#496](https://github.com/Patricoaa/ERPGrafico/issues/496)) ([93f77a9](https://github.com/Patricoaa/ERPGrafico/commit/93f77a9267a0b8c20ce7c025d14b778a5e751c9c))

### [0.4.84](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.83...v0.4.84) (2026-12-06)


### 🧪 Testing

* **frontend:** la lista de no-unsafe sigue a los hooks movidos ([#496](https://github.com/Patricoaa/ERPGrafico/issues/496)) ([dbf156e](https://github.com/Patricoaa/ERPGrafico/commit/dbf156e70f2cf2429327a61c0495a8ea2afd54ed))


### ⚙️ Refactors

* **forms:** migra los sueltos restantes a FormStack/FormGrid (ADR-0172 fase 4d-3) ([56065d3](https://github.com/Patricoaa/ERPGrafico/commit/56065d34e81a9052afba9bfbd544133c951a7d8a)), closes [#505](https://github.com/Patricoaa/ERPGrafico/issues/505) [#506](https://github.com/Patricoaa/ERPGrafico/issues/506) [#453](https://github.com/Patricoaa/ERPGrafico/issues/453)
* **frontend:** la capa genérica deja de importar features, F3 de [#496](https://github.com/Patricoaa/ERPGrafico/issues/496) (ADR-0181) ([c5ac8ee](https://github.com/Patricoaa/ERPGrafico/commit/c5ac8ee9903c3c40d0af62999990c40da240e6cc))
* **frontend:** navegación y consultas de selectores pasan a la capa genérica ([#496](https://github.com/Patricoaa/ERPGrafico/issues/496)) ([62e9c58](https://github.com/Patricoaa/ERPGrafico/commit/62e9c586f2970538c21a2e6f75be5aacce6042ad))


### 📚 Documentation

* **adr:** 0181 aceptado por el propietario ([43d29e7](https://github.com/Patricoaa/ERPGrafico/commit/43d29e7e952d7fd57532c1ac6f83fefd83b36367))


### 🐛 Bug Fixes

* **frontend:** lint de paginación cubre los hooks movidos y se corrige una ruta citada ([#496](https://github.com/Patricoaa/ERPGrafico/issues/496)) ([5150e11](https://github.com/Patricoaa/ERPGrafico/commit/5150e118f4b85c76ab2d8351de0a61147106a11c))

### [0.4.83](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.82...v0.4.83) (2026-12-06)

### [0.4.82](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.81...v0.4.82) (2026-12-06)


### ⚙️ Refactors

* **forms:** migra DteFolioFields y ManufacturingSpecsEditor a FormStack/FormGrid (ADR-0172 fase 4d-2) ([2fe1123](https://github.com/Patricoaa/ERPGrafico/commit/2fe1123bd0c6a84c99e4c8505a3f959eecfc34d1)), closes [#453](https://github.com/Patricoaa/ERPGrafico/issues/453)
* **forms:** migra pestañas de producto, regla de precio y líneas de producción a FormStack/FormGrid (ADR-0172 fase 4d-1) ([dde3e3f](https://github.com/Patricoaa/ERPGrafico/commit/dde3e3f46c141150702c37dc39670e9f9f371d5d)), closes [#453](https://github.com/Patricoaa/ERPGrafico/issues/453)

### [0.4.81](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.80...v0.4.81) (2026-12-06)


### ⚙️ Refactors

* **frontend:** dentro de un barrel se importa el archivo, no el barrel ([#496](https://github.com/Patricoaa/ERPGrafico/issues/496)) ([28e34bd](https://github.com/Patricoaa/ERPGrafico/commit/28e34bd184202ebc621a67ade70eb1268098bc7e))

### [0.4.80](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.79...v0.4.80) (2026-12-06)


### 🐛 Bug Fixes

* **frontend:** dos definiciones de entidad ya no dependen del orden de importación ([#496](https://github.com/Patricoaa/ERPGrafico/issues/496)) ([ce04e40](https://github.com/Patricoaa/ERPGrafico/commit/ce04e40c9bebf634a39584c157b0b109396012d1))


### 🧪 Testing

* **frontend:** trinquete de ciclos de importación, ADR-0180 y regla G61 ([#496](https://github.com/Patricoaa/ERPGrafico/issues/496)) ([2fe9a63](https://github.com/Patricoaa/ERPGrafico/commit/2fe9a63fded5ddc24d79b937cde502c87e8d4fc1))

### [0.4.79](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.78...v0.4.79) (2026-12-05)


### 🐛 Bug Fixes

* **core:** la respuesta idempotente es del usuario y del recurso ([#475](https://github.com/Patricoaa/ERPGrafico/issues/475)) ([43d4c5e](https://github.com/Patricoaa/ERPGrafico/commit/43d4c5ed9519aff941b17b34dfba2481098a3484))

### [0.4.78](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.77...v0.4.78) (2026-12-05)

### [0.4.77](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.76...v0.4.77) (2026-12-05)


### 🐛 Bug Fixes

* **tax:** registrar sin asiento la declaración F29 sin movimiento ([#480](https://github.com/Patricoaa/ERPGrafico/issues/480)) ([50cdf4e](https://github.com/Patricoaa/ERPGrafico/commit/50cdf4eed95a8d3d96afb87c1f1c23fd4a142fb2))


### 🚀 Maintenance

* **backend:** borrar los scripts de depuración y bajar el trinquete a 213 ([16e3a6f](https://github.com/Patricoaa/ERPGrafico/commit/16e3a6f7ffb31aba8fae07e729414263e6eabd85))

### [0.4.76](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.75...v0.4.76) (2026-12-05)


### 🐛 Bug Fixes

* limitar la recuperación de castigos y crear la ubicación interna de la bodega ([#489](https://github.com/Patricoaa/ERPGrafico/issues/489)) ([1145918](https://github.com/Patricoaa/ERPGrafico/commit/1145918916ad674f891575ece99f870f19b72da8))

### [0.4.75](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.74...v0.4.75) (2026-12-05)


### 📚 Documentation

* **adr:** 0177 aceptado por el propietario ([2bf3881](https://github.com/Patricoaa/ERPGrafico/commit/2bf3881c0a1d041cd4525478496650d21777b629))
* registrar las reglas de integridad de asientos ([#485](https://github.com/Patricoaa/ERPGrafico/issues/485)) ([3a3cbe7](https://github.com/Patricoaa/ERPGrafico/commit/3a3cbe7ad87cfd4638d75554c1eddfc22c0353e6))

### [0.4.74](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.73...v0.4.74) (2026-12-05)


### 🚀 Maintenance

* **backend:** arreglos automáticos de Ruff y trinquete a 229 ([0b01545](https://github.com/Patricoaa/ERPGrafico/commit/0b01545e9214f894b7cb7da977a39bc66bb77c7d))

### [0.4.73](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.72...v0.4.73) (2026-12-05)

### [0.4.72](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.71...v0.4.72) (2026-12-05)


### 📚 Documentation

* diseño de CI en paralelo ([#483](https://github.com/Patricoaa/ERPGrafico/issues/483)) ([aa4a7f6](https://github.com/Patricoaa/ERPGrafico/commit/aa4a7f6d09920941f91e64f6ae4ed22e96f81cb7))

### [0.4.71](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.70...v0.4.71) (2026-12-05)


### 🧪 Testing

* cubre los cinco flujos contables sin tests ([2c6ab42](https://github.com/Patricoaa/ERPGrafico/commit/2c6ab42598f65a728ce422d0d0db7a2b7cd1951b))


### 🐛 Bug Fixes

* **accounting:** valida la recuperación de deuda y los ajustes al confirmar cartola ([b356c3b](https://github.com/Patricoaa/ERPGrafico/commit/b356c3bdc5a8c0d4b97219dba70d0491a543b87f))

### [0.4.70](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.69...v0.4.70) (2026-12-05)


### 🧪 Testing

* **accounting:** los subprocesos del gancho usan su propia base ([b5d7664](https://github.com/Patricoaa/ERPGrafico/commit/b5d7664cb4831cc2e1fbb18b8b63ffdb64019205))
* **accounting:** un test no puede dejar asientos inválidos ([db7be18](https://github.com/Patricoaa/ERPGrafico/commit/db7be185700c43aece94fa7ce4467d1023832c11))

### [0.4.69](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.68...v0.4.69) (2026-12-05)


### ✨ Features

* **accounting:** reglas de integridad de asientos y su auditoría ([8404061](https://github.com/Patricoaa/ERPGrafico/commit/8404061e2b476c0f382839395450f5e14ae19202))


### 📚 Documentation

* estados que cubren las reglas de asiento ([61d0e76](https://github.com/Patricoaa/ERPGrafico/commit/61d0e768512c683963e96e06593f884026391de7))

### [0.4.68](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.67...v0.4.68) (2026-12-05)


### 📚 Documentation

* diseño de integridad de dinero (detectar y congelar) ([ea57328](https://github.com/Patricoaa/ERPGrafico/commit/ea57328da8c4f34f233aba05051df8699bb8e826))


### 🧪 Testing

* **accounting:** congela los caminos que publican asientos ([dc42e42](https://github.com/Patricoaa/ERPGrafico/commit/dc42e426c14d2db8e077fdfdf18884749edc2973))

### [0.4.67](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.66...v0.4.67) (2026-12-05)

### [0.4.66](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.65...v0.4.66) (2026-12-05)


### 🐛 Bug Fixes

* **security:** el permiso por defecto deniega cuando no puede comprobar ([4e45cb0](https://github.com/Patricoaa/ERPGrafico/commit/4e45cb046fa9438cea2696e0552627b7dbd90209)), closes [#474](https://github.com/Patricoaa/ERPGrafico/issues/474)


### 📚 Documentation

* **tooling:** el uso de graphify pasa a ser opcional ([ebf9cfe](https://github.com/Patricoaa/ERPGrafico/commit/ebf9cfe5d1b44ef9f203fa7c4ebf6736ab17cab7))

### [0.4.65](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.64...v0.4.65) (2026-12-05)

### [0.4.64](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.63...v0.4.64) (2026-12-05)


### 📚 Documentation

* entrada común para agentes ([b6015a6](https://github.com/Patricoaa/ERPGrafico/commit/b6015a62cb5cb7bae9f945be5653548abeb79c25))


### 🚀 Maintenance

* **docs:** excluye historia de las búsquedas y congela rutas rotas ([6d14629](https://github.com/Patricoaa/ERPGrafico/commit/6d1462944040de974a1463bff1d6c1007e613310))

### [0.4.63](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.62...v0.4.63) (2026-12-05)


### 📚 Documentation

* **governance:** GOVERNANCE.md como fuente única, con estado y control (ADR-0176) ([c88ea5f](https://github.com/Patricoaa/ERPGrafico/commit/c88ea5f26a91c8046219a40b20f95cd6565fcd8f))

### [0.4.62](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.61...v0.4.62) (2026-12-05)


### 📚 Documentation

* inventario de reglas y diseño de fuente única (pendiente de aprobación) ([483d073](https://github.com/Patricoaa/ERPGrafico/commit/483d0738e77701654a31378dc2caedecf2d7d89f))
* marca como ejecutado el plan de secretos ([448e418](https://github.com/Patricoaa/ERPGrafico/commit/448e418bd6ba774b12208b37646a660a30163ca3))
* planes de la etapa 2 y de secretos fuera del repo ([e1a542f](https://github.com/Patricoaa/ERPGrafico/commit/e1a542fbac8a8e270711c91e573be5b28c937b0f))

### [0.4.61](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.60...v0.4.61) (2026-12-05)


### 🚀 Maintenance

* **security:** deja de versionar archivos de entorno y respaldos de BD ([f64e64d](https://github.com/Patricoaa/ERPGrafico/commit/f64e64daf679d65f35fc7e84a60e7aeefb580b37))


### 🐛 Bug Fixes

* **security:** el escaneo de secretos no puede salir verde sin escanear ([82733a8](https://github.com/Patricoaa/ERPGrafico/commit/82733a87b2a23c83d4fc5b46b803d79ae2aa4a7c))

### [0.4.60](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.59...v0.4.60) (2026-12-05)


### 🚀 Maintenance

* **frontend:** elimina los componentes sin uso que figuraban en ADR-0172 fase 4d ([48ac38b](https://github.com/Patricoaa/ERPGrafico/commit/48ac38b72cf60a1dcdb5ad8e2d6c5e0cbb0c766d)), closes [#453](https://github.com/Patricoaa/ERPGrafico/issues/453)

### [0.4.59](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.58...v0.4.59) (2026-12-05)


### ⚙️ Refactors

* **forms:** cierra los 5 archivos restantes de fase 4c (ADR-0172) ([245eb4c](https://github.com/Patricoaa/ERPGrafico/commit/245eb4caa663e37208f2b77f3bfe15f8a6e3ba08)), closes [#451](https://github.com/Patricoaa/ERPGrafico/issues/451) [#451](https://github.com/Patricoaa/ERPGrafico/issues/451)


### 💅 Styling

* **layout:** quita el padding duplicado en conteos y en el drawer de inteligencia de conciliación ([1d558b2](https://github.com/Patricoaa/ERPGrafico/commit/1d558b2eb928b09844297350fa3ea620c6d68e78))


### 📚 Documentation

* **adr:** estado de los baselines de ADR-0172 tras las fases 4a a 4c ([1f2a7ff](https://github.com/Patricoaa/ERPGrafico/commit/1f2a7ffb290dd4ab7cdcc24d25e664721fc265ff))

### [0.4.58](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.57...v0.4.58) (2026-12-05)


### ✨ Features

* **inventory:** el conteo se arma agregando y quitando líneas ([ff8c248](https://github.com/Patricoaa/ERPGrafico/commit/ff8c248470e27e2ca65455a48ba2d1e69394fb67))


### 💅 Styling

* quita el padding duplicado en conteos y en el panel de conciliación ([5a60aa9](https://github.com/Patricoaa/ERPGrafico/commit/5a60aa93f4fb0452f8c4fc5c90ab1a41c449b46d))


### 🐛 Bug Fixes

* **inventory:** el drawer de conteo apila con FormStack / FormGrid (ADR-0172) ([ee576a9](https://github.com/Patricoaa/ERPGrafico/commit/ee576a9c964fd64adc61762d8eefd6298ff0e1b6))
* **inventory:** la cuenta de las ubicaciones de ajuste se sincroniza antes de cargar los detalles ([7d20160](https://github.com/Patricoaa/ERPGrafico/commit/7d20160861eae93b7eaad3d436d52bec657509d0))

### [0.4.57](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.56...v0.4.57) (2026-12-04)


### ✨ Features

* **selectors:** ariaLabel en los selectores inline de usuario y grupo ([1934af1](https://github.com/Patricoaa/ERPGrafico/commit/1934af1661e7b7d8c3d6db3e6735883482d2a62b))
* **shared:** Section.Row apila controles anchos (ADR-0174) ([172363f](https://github.com/Patricoaa/ERPGrafico/commit/172363f93a167daa1fbe139b3b5c2977a47f7db9))


### 🧪 Testing

* **workflow:** nombrar el wrapper de la prueba de caché ([40256b7](https://github.com/Patricoaa/ERPGrafico/commit/40256b72e124668ebeb740b2451af81cf3151d14))


### ⚙️ Refactors

* **settings:** contacto vinculado con el selector canónico, sin botones de sync ni edición ([81816b4](https://github.com/Patricoaa/ERPGrafico/commit/81816b46cb6723970e40e7cdb1c229d78aec4d5c))
* **settings:** cuentas contables en Section.Row ([6a42803](https://github.com/Patricoaa/ERPGrafico/commit/6a42803c3ed8b48800949c1bf8fe736769e9c012))
* **settings:** Empresa · General en Section.Row ([a5ee10e](https://github.com/Patricoaa/ERPGrafico/commit/a5ee10e63fa470eca8ae700296d039c0501a1608))
* **settings:** Empresa · Identidad visual en Section.Row ([87872b7](https://github.com/Patricoaa/ERPGrafico/commit/87872b705206bd4bbf50392c191cdd3f4810e76c))
* **workflow:** aprobaciones y tareas en Section.Row ([4e7b32e](https://github.com/Patricoaa/ERPGrafico/commit/4e7b32e31bfc56148bb94b6aa568200ad494799a))
* **workflow:** notificaciones en Section.Row ([744b67e](https://github.com/Patricoaa/ERPGrafico/commit/744b67e247b97d116e6568411c64cedb326aa3e2))
* **workflow:** políticas de aprobación en Section.Row ([bb50114](https://github.com/Patricoaa/ERPGrafico/commit/bb501144c7f3f575aa5757fa1f620352e33b8a0a))


### 💅 Styling

* **settings:** Documentos en dos columnas y acciones de AFP como iconos ([089818d](https://github.com/Patricoaa/ERPGrafico/commit/089818dd87af2782d0af08ed84746ec7249d0dfb))
* **workflow:** responsable sin gap manual y segmentado compacto ([e83996f](https://github.com/Patricoaa/ERPGrafico/commit/e83996f639d3a75733484dcd7255c703e77284c4))


### 🐛 Bug Fixes

* **autosave:** no guardar al recibir datos del servidor ni crear reglas duplicadas (ADR-0175) ([8b6e85b](https://github.com/Patricoaa/ERPGrafico/commit/8b6e85b03053cbb277b6963bf31f52d91202cb2a))
* **autosave:** no perder lo editado mientras se guarda ni enviar valores inválidos ([3c2eb7a](https://github.com/Patricoaa/ERPGrafico/commit/3c2eb7a2ed4f7cdcab42e7df58c5ec992bb3d9e3))
* **selectors:** el correo cede espacio antes que el nombre de usuario ([da61e05](https://github.com/Patricoaa/ERPGrafico/commit/da61e05edd0cf6650dd446bf16894ec084d47dc0))
* **settings:** detalles de Cuentas, cuentas faltantes en Impuestos y recorte del Select ([d7deef2](https://github.com/Patricoaa/ERPGrafico/commit/d7deef219f3045393044fc32988fc0068eb53a9b))
* **settings:** Empresa guarda con logo subido ([49d3baf](https://github.com/Patricoaa/ERPGrafico/commit/49d3baf42171caf1480eba55ad10c785bb83227f))
* **settings:** RRHH carga el formulario en un efecto y no durante el render ([2e832ae](https://github.com/Patricoaa/ERPGrafico/commit/2e832ae71122fb67936374bf9db9af4a420ec180))
* **settings:** truncar el contacto vinculado y cubrir la sincronización ([bb56270](https://github.com/Patricoaa/ERPGrafico/commit/bb56270d3e20a6d10f8a2b71b5ba8eda32f9983b))
* **workflow:** el eco del umbral no reescribe el campo y un refresco fallido no oculta las políticas ([0270ade](https://github.com/Patricoaa/ERPGrafico/commit/0270ade330ae3de621f0310df13f9dfa2cc69f3d))
* **workflow:** mostrar las reglas guardadas y la pestaña Notificaciones ([745d2c9](https://github.com/Patricoaa/ERPGrafico/commit/745d2c94896dba9c12cccfb0bab7f5e9c5c77851))
* **workflow:** nombre del documento al borrar una política y reintento si falla la carga ([b892a61](https://github.com/Patricoaa/ERPGrafico/commit/b892a615f9e6f4b96f1919f7dcca9b9be94e89c8))
* **workflow:** refrescar reglas y ajustes al guardar sin perder la opción Usuario/Grupo ([496c05b](https://github.com/Patricoaa/ERPGrafico/commit/496c05bfef3e71f796a7120ee8f9f5993adf73c3))

### [0.4.56](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.55...v0.4.56) (2026-12-04)


### ⚙️ Refactors

* **settings:** restaura la migración de las vistas a Section.Row ([b9cbe8f](https://github.com/Patricoaa/ERPGrafico/commit/b9cbe8f7c2c38c08c5ea9cac7a914762802a396a)), closes [#463](https://github.com/Patricoaa/ERPGrafico/issues/463)


### ✨ Features

* ajustes menores UI ([12fd976](https://github.com/Patricoaa/ERPGrafico/commit/12fd97647178976b00a19376477ab4c936138898))


### 🐛 Bug Fixes

* **settings:** aviso de guardado como franja a sangre y tiempo relativo vivo ([1d2e90f](https://github.com/Patricoaa/ERPGrafico/commit/1d2e90f8770884f74bc1531437ad5b7ac5eb84ca))
* **settings:** estado de guardado bajo la vista y sin bucle de render ([2e7c64d](https://github.com/Patricoaa/ERPGrafico/commit/2e7c64dba8c4253fa6eba71a2167e7d6d035d26e))

### [0.4.55](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.54...v0.4.55) (2026-12-04)


### ⚙️ Refactors

* **settings:** migrate configuration panels to sections ([cea233b](https://github.com/Patricoaa/ERPGrafico/commit/cea233bb8805951fee9c98696224e8cb0380ce28))


### 🐛 Bug Fixes

* resolve maximum update depth exceeded in SettingsSaveStatusProvider useCallback ([698cf8f](https://github.com/Patricoaa/ERPGrafico/commit/698cf8f4fe7dcf81fdb81cc4d6a1c2722ad920ec))
* **settings:** break SettingsSaveStatus update loop without refs ([1f3d95c](https://github.com/Patricoaa/ERPGrafico/commit/1f3d95c8e2608b3593218eecc17bee42251f8ccd))


### 🧪 Testing

* **forms:** retira del baseline RcvSettingsView, ya migrado a FormStack ([c776f7c](https://github.com/Patricoaa/ERPGrafico/commit/c776f7c3e7d9a2fe421cb5b5ccb16d859d728291))

### [0.4.54](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.53...v0.4.54) (2026-12-03)


### ⚙️ Refactors

* **forms:** migra los wizards y sus pasos a FormStack/FormGrid (ADR-0172 fase 4b) ([1ff2f39](https://github.com/Patricoaa/ERPGrafico/commit/1ff2f393ddde1c6bb6e2d20ea44871b583336d22)), closes [#450](https://github.com/Patricoaa/ERPGrafico/issues/450)

### [0.4.53](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.52...v0.4.53) (2026-12-03)


### ✨ Features

* **ui:** polish workspace tabs and modal surfaces ([6deee44](https://github.com/Patricoaa/ERPGrafico/commit/6deee4473aa0215c99f442229b8fd8b52b902991))

### [0.4.52](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.51...v0.4.52) (2026-12-03)


### 🚀 Maintenance

* PR1 fixes - orderings, validator, Select, script manual, pagination tests ([70205b1](https://github.com/Patricoaa/ERPGrafico/commit/70205b1dd2818bd064d01c33f64322f5ba1bdd35))


### 🐛 Bug Fixes

* **billing:** usa la fecha local en el script de smoke de notas ([fcf28a7](https://github.com/Patricoaa/ERPGrafico/commit/fcf28a7d05a2656645b41c3d50a47bc2c6c1721d))
* completa los archivos que faltaban en PR1 ([fa67d07](https://github.com/Patricoaa/ERPGrafico/commit/fa67d07482662f262dc50bf341354eba6caafb3e))

### [0.4.51](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.50...v0.4.51) (2026-12-03)


### 🐛 Bug Fixes

* wrap fireEvent.click in act() and waitFor modal close in choose operator helper ([29f3850](https://github.com/Patricoaa/ERPGrafico/commit/29f3850b22dcdec41b641d1c2e5a89ae069c5e09))


### ⚙️ Refactors

* **forms:** migra los modales a FormStack/FormGrid (ADR-0172 fase 4a) ([78f44d0](https://github.com/Patricoaa/ERPGrafico/commit/78f44d004e4514dc5accb8ba2a337feb89b8926e)), closes [#449](https://github.com/Patricoaa/ERPGrafico/issues/449)

### [0.4.50](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.49...v0.4.50) (2026-12-03)


### 🚀 Maintenance

* add NODE_NO_WARNINGS env var in vitest setup ([3337a47](https://github.com/Patricoaa/ERPGrafico/commit/3337a478e18d7068802a74845175849326c6f48b))

### [0.4.49](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.48...v0.4.49) (2026-12-03)


### 🐛 Bug Fixes

* **production:** cumplir contrato card-family en pasos de OT ([22fa385](https://github.com/Patricoaa/ERPGrafico/commit/22fa3856cd0ca6507c812ca5f5ce3de4e8e2dc69))

### [0.4.48](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.47...v0.4.48) (2026-12-03)


### 📚 Documentation

* **adr-0169:** ajustes de la implementación de la fase 3 ([c965b8e](https://github.com/Patricoaa/ERPGrafico/commit/c965b8e11940d60540b6e339ee243b80d5c3d5af))
* **adr-0169:** ajustes de la implementación de la fase 4 ([8ea90e3](https://github.com/Patricoaa/ERPGrafico/commit/8ea90e33bc29c63eb1718c8e2ca6bd631835c5d8))


### ⚙️ Refactors

* **drawers:** cierra baseline ADR-0172 de drawers ([#448](https://github.com/Patricoaa/ERPGrafico/issues/448)) ([8eee90e](https://github.com/Patricoaa/ERPGrafico/commit/8eee90e3ceb4bb14fb090ddff7264a4adff56b6f))

### [0.4.47](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.46...v0.4.47) (2026-12-03)


### ✨ Features

* **drawers:** CashMovement, StockMove y TerminalBatch pasan a record (ADR-0172 fase 3) ([a26fb5a](https://github.com/Patricoaa/ERPGrafico/commit/a26fb5a78a4b06abcbfcba6b9f76d61818e62c49))
* **forms:** drawers master y registros del sistema en FormStack/FormGrid (ADR-0172 fase 3) ([6bc8a02](https://github.com/Patricoaa/ERPGrafico/commit/6bc8a027973bdda718de27f26ca93bef2f822181))


### ⚙️ Refactors

* **drawers:** pestañas fill, form.lockFields y cierre de los pendientes de cuerpo (ADR-0172 fase 3) ([ed52f98](https://github.com/Patricoaa/ERPGrafico/commit/ed52f98f4de1537b45e9544ac1d0488cd380f31b))
* **drawers:** retira el modo inline muerto de JournalEntry y PaymentForm (ADR-0172 fase 3) ([fed6f8d](https://github.com/Patricoaa/ERPGrafico/commit/fed6f8d14e41a05162e0ad2796ac171119143caf))
* **drawers:** retira noPadding y className de pestaña, forceMount y reclasificaciones de cuerpo (ADR-0172 fase 3) ([8893e9d](https://github.com/Patricoaa/ERPGrafico/commit/8893e9de2666b431b0fcda4c5d45a5a052f76221))


### 📚 Documentation

* **adr-0172:** baselines medidos al cierre de la fase 3 y fase 4 en cinco issues ([7baa52c](https://github.com/Patricoaa/ERPGrafico/commit/7baa52c32508339e60d43118c8453d90452f7c4e))


### 🐛 Bug Fixes

* **drawers:** memoización estable del outputRef en los records del sistema ([2b583b0](https://github.com/Patricoaa/ERPGrafico/commit/2b583b0e4ac19c3c49893d9c58c80274d5b38f3f))

### [0.4.46](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.45...v0.4.46) (2026-12-02)


### ✨ Features

* **forms:** drawers catalog y formularios de operación migran a FormStack/FormGrid (ADR-0172 fase 2) ([0e678bd](https://github.com/Patricoaa/ERPGrafico/commit/0e678bdedd002f29543320e635d0a2b4e6202f29))

### [0.4.45](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.44...v0.4.45) (2026-12-02)


### ✨ Features

* **forms:** FormStack, FormGrid y roles de ritmo en globals.css (ADR-0172 fase 1) ([2b8e0c1](https://github.com/Patricoaa/ERPGrafico/commit/2b8e0c1b1b37b07046144a999216f4c46f30af7e))


### 🧪 Testing

* **drawer:** el padding global de las pestañas es p-drawer-body ([1a74b9f](https://github.com/Patricoaa/ERPGrafico/commit/1a74b9ff6962c309d7026e902c1cb3b3ff3e3764))

### [0.4.44](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.43...v0.4.44) (2026-12-02)


### 📚 Documentation

* **adr-0172:** decisiones de pestañas, registros del sistema y ledger ([d1f262d](https://github.com/Patricoaa/ERPGrafico/commit/d1f262da94a96c9b3cc8f95c0c64e90f45dac2fd))
* retira FormSplitLayout y FormSection de contratos y playbooks vivos (ADR-0170, ADR-0136) ([f37d279](https://github.com/Patricoaa/ERPGrafico/commit/f37d2796a15b1877c1cedfaaee389c3d64a7890f))

### [0.4.43](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.42...v0.4.43) (2026-12-02)


### ⚙️ Refactors

* **test:** clasificación del registro de drawers a un módulo compartido ([0cd9756](https://github.com/Patricoaa/ERPGrafico/commit/0cd97569709cec32a58f90216b1fa148b550f701))


### 📚 Documentation

* **contracts:** ritmo de formularios y prueba de contrato del cuerpo (ADR-0172) ([172b10a](https://github.com/Patricoaa/ERPGrafico/commit/172b10a5398cc67e1eaa958bee10d8e52b7470e1))


### 🚀 Maintenance

* **tests:** import type en formContainers ([3acd29c](https://github.com/Patricoaa/ERPGrafico/commit/3acd29ca360fc6851826430320ad64ea364c239a))


### 🧪 Testing

* **drawers:** analizador estático del cuerpo de un drawer ([4c26a86](https://github.com/Patricoaa/ERPGrafico/commit/4c26a8666b96e3f9688b6643a562ae80e319afc0))
* **drawers:** cierra vías de escape del contrato de cuerpo (className de pestañas, pt/pb, arquetipo no literal, SummaryPanel) ([297d829](https://github.com/Patricoaa/ERPGrafico/commit/297d82950074c5049ded1b61c52be31aa9978c2e))
* **drawers:** el contrato de cuerpo lee pestañas con spread/helper, renderX, drawers de operación y DocumentDrawerShell ([c8c5ae1](https://github.com/Patricoaa/ERPGrafico/commit/c8c5ae193a12ab9c8c6f30e04abb6f53cb6e34a4))
* **drawers:** ledger exige Collection sin form; MetricStrip solo con totales ([fa53d77](https://github.com/Patricoaa/ERPGrafico/commit/fa53d77d3fa78b338c5bc1ccfcc04e41a2c5285e))
* **drawers:** prueba de contrato del cuerpo por arquetipo con baseline (ADR-0172) ([e38128d](https://github.com/Patricoaa/ERPGrafico/commit/e38128d68fdeffef2877fc8691744c6a411cf921))
* **drawers:** reglas del cuerpo por arquetipo (ADR-0172) ([f0c93a0](https://github.com/Patricoaa/ERPGrafico/commit/f0c93a00acd1aef1b1d3a8d8c15b23578b13e079))
* **forms:** cobertura completa de los contratos (hijos importados, multiple-frames, archetype dinámico, campos y escalas de form-surfaces) ([a18c297](https://github.com/Patricoaa/ERPGrafico/commit/a18c297025094796dc0927b01dcbfc8b3dca7afe))
* **forms:** prueba de contrato del ritmo de campos en las superficies de formulario (ADR-0172) ([8b27e64](https://github.com/Patricoaa/ERPGrafico/commit/8b27e641d155146c9351bf2e4efa8125e36d49c8))

### [0.4.42](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.41...v0.4.42) (2026-12-02)

### [0.4.41](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.40...v0.4.41) (2026-12-02)


### ⚙️ Refactors

* **modals:** icon y FormFooter en los modales de operación (2.3) ([6bb726e](https://github.com/Patricoaa/ERPGrafico/commit/6bb726e2d0e535db558c5cdf1b0b1237d5a0da5e))
* **modals:** sin confirm() nativo ni AlertDialog suelto (2.5) ([144c711](https://github.com/Patricoaa/ERPGrafico/commit/144c7119dfeed13226d3d005f232c0a59e1cf68c))
* **modals:** tamaño explícito y por forma en modales de operación (2.4) ([192e341](https://github.com/Patricoaa/ERPGrafico/commit/192e3419897f19dee1cd41bf52667406bbde5162))


### 🚀 Maintenance

* **polish:** quitar parentId muerto de cuentas y filtrar por permiso las acciones de PartnerDrawer ([5f352a4](https://github.com/Patricoaa/ERPGrafico/commit/5f352a478bc74022de1c6508bccebb041dbf068e))
* **ui:** NumpadModal declara asDialog={true} explícito ([332e605](https://github.com/Patricoaa/ERPGrafico/commit/332e60553449838da402f00cbc66a5612d630220))


### 🐛 Bug Fixes

* **drawer:** ids únicos en el menú ⋮ cuando varias acciones comparten tipo ([e75d8bb](https://github.com/Patricoaa/ERPGrafico/commit/e75d8bb0c4fcf32f7890a320ba819768c52cbc65))

### [0.4.40](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.39...v0.4.40) (2026-12-02)


### 📚 Documentation

* **adr:** 0172 ritmo de formularios — FormStack, FormGrid y prueba de contrato por arquetipo ([4b22f8b](https://github.com/Patricoaa/ERPGrafico/commit/4b22f8b24128142e79a5bc878b51d59e2dd97519))

### [0.4.39](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.38...v0.4.39) (2026-12-02)

### [0.4.38](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.37...v0.4.38) (2026-12-02)


### ⚙️ Refactors

* **modals:** renombrar modales de operación al sufijo Modal (2.2) ([d97d62f](https://github.com/Patricoaa/ERPGrafico/commit/d97d62fdc0374e6bb3a13ed4d8f84ec7b3d7bdc4))


### 🚀 Maintenance

* **registry:** quitar alias muertos pos.terminal, sales.posterminal e inventory.customfieldtemplate ([a137a87](https://github.com/Patricoaa/ERPGrafico/commit/a137a871108d819e95bfec406adb57c7248d93a7))

### [0.4.37](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.36...v0.4.37) (2026-12-02)


### 🧪 Testing

* **modals:** ratchet de política de modales de operación (clasificación, nombre, icon, pie, tamaño, Dialog y confirm nativo) ([0fca334](https://github.com/Patricoaa/ERPGrafico/commit/0fca334a95b4df184663d36a3e90f705c8c4a3a5))

### [0.4.36](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.35...v0.4.36) (2026-12-02)


### ⚙️ Refactors

* **drawers:** asiento contable sobre EntityDrawer y consistencia de los documentos (ADR-0170) ([b5efa2a](https://github.com/Patricoaa/ERPGrafico/commit/b5efa2a7c8e917f900862d1fb54c4734e71be0a6))


### 🐛 Bug Fixes

* **accounting:** JournalEntryViewSet usa EditPolicyMixin porque el asiento declara edit_policy (ADR-0091) ([8ab3526](https://github.com/Patricoaa/ERPGrafico/commit/8ab3526c0f403a21bf1ac24c4d07dc495a7040e9))

### [0.4.35](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.34...v0.4.35) (2026-12-02)


### ⚙️ Refactors

* **drawers:** formularios de operación y ledgers sobre EntityDrawer; documentos sin tinte; pruebas de erosión (ADR-0170) ([5871c90](https://github.com/Patricoaa/ERPGrafico/commit/5871c90bed183cc54d0c60d908f29f01813b18e7))

### [0.4.34](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.33...v0.4.34) (2026-12-02)


### ✨ Features

* **inventory:** conteo de inventario sobre EditableCollection y DocumentSheet (ADR-0170) ([3582080](https://github.com/Patricoaa/ERPGrafico/commit/3582080d60813358d6d9ef33fd29239cf832bacd))
* **inventory:** el conteo de inventario es un tipo documental con su documento de ajuste (ADR-0080) ([7d64faf](https://github.com/Patricoaa/ERPGrafico/commit/7d64fafbdda9b9876d8597050cc3aee62b2f9a3d))

### [0.4.33](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.32...v0.4.33) (2026-12-02)


### ✨ Features

* **treasury:** estado de cuenta de tarjeta como EntityDrawer record; reclasifica nómina y préstamo como document (ADR-0170) ([c9e103b](https://github.com/Patricoaa/ERPGrafico/commit/c9e103b95babba726c38ae1e10a3a19022d67974))

### [0.4.32](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.31...v0.4.32) (2026-12-02)


### 🧪 Testing

* **drawers:** prueba de contrato del marco sobre ENTITY_DRAWERS (ADR-0170, fase 8) ([ada6ebd](https://github.com/Patricoaa/ERPGrafico/commit/ada6ebdcbeef46e6e83cfb0e1725ab9827e43910))


### ⚙️ Refactors

* **drawers:** Bank/PaymentMethod/EmployeeMovement/RcvImport sobre el marco y retiro de FormSplitLayout, useDrawerMode y Drawer.mode (ADR-0170, fase 8) ([f6d632c](https://github.com/Patricoaa/ERPGrafico/commit/f6d632cac46a94b4f19e314f6f1aeddf726235af))


### 📚 Documentation

* **drawers:** contrato de drawers y ADR-0170 sin FormSplitLayout/useDrawerMode (fase 8) ([2c6446f](https://github.com/Patricoaa/ERPGrafico/commit/2c6446f400d760f34a55ad02d943c5183aff031c))

### [0.4.31](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.30...v0.4.31) (2026-12-02)


### ✨ Features

* **drawers:** DrawerFrame común a EntityDrawer y DocumentDrawerShell (ADR-0170, fase 7) ([b7cb8b7](https://github.com/Patricoaa/ERPGrafico/commit/b7cb8b7d0c72b25d7fa2f505eefb9e12cd4afe47))

### [0.4.30](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.29...v0.4.30) (2026-12-02)


### 📚 Documentation

* plan por lotes del resto de master (ADR-0170 fase 5) ([54b95b2](https://github.com/Patricoaa/ERPGrafico/commit/54b95b235699aae6e6ab6335e694ff2133983875))


### 🐛 Bug Fixes

* **drawers:** formulario del pie con id único y solo abierto, error de pestañas en usuarios, bloqueo mientras guarda (ADR-0170, lote B) ([5486992](https://github.com/Patricoaa/ERPGrafico/commit/54869925a47c09b21cd4f24e436ecc7ad96f6309))
* **drawers:** lista de cajas incluye archivadas, filtro is_active acotado, cuentas esperan el detalle y avisan sesión POS (ADR-0170, lote A) ([2680d2a](https://github.com/Patricoaa/ERPGrafico/commit/2680d2ac596b42a87032228b19fcaa8f839d6139))
* **drawers:** permiso real de LdM, diálogos de línea de crédito, detalle de producto por useProduct, formulario en portal e ids únicos (ADR-0170, lote C) ([901176b](https://github.com/Patricoaa/ERPGrafico/commit/901176bc6de91f46c6ecd634a28248acfdef0dea))
* **sales:** caja archivada abre y se reactiva, sin eliminar caja POS, acciones esperan el detalle (ADR-0170, lote A) ([22b01f8](https://github.com/Patricoaa/ERPGrafico/commit/22b01f80e8ba158caead9d2da7f97dfb4ab92eb7))


### ✨ Features

* **accounting:** AccountDrawer sobre EntityDrawer master con acciones únicas (ADR-0170, lote A) ([0fd16cc](https://github.com/Patricoaa/ERPGrafico/commit/0fd16cc0e8fc04d6f839e9f42c14cb1570cc81b6))
* **drawers:** TerminalSyncRunDrawer y RcvDocumentDrawer sobre EntityDrawer record (ADR-0170, fase 6) ([959443d](https://github.com/Patricoaa/ERPGrafico/commit/959443d7a0338243616fbb06948859e5617c35c4))
* **hr:** EmployeeDrawer sobre EntityDrawer master con acciones únicas (ADR-0170, lote B) ([8bdd809](https://github.com/Patricoaa/ERPGrafico/commit/8bdd809bc83a3400af95b3db0617ceed7a06d5b8))
* **inventory:** ProductDrawer sobre EntityDrawer master con detalle por id (ADR-0170, lote C) ([627d561](https://github.com/Patricoaa/ERPGrafico/commit/627d56120157f2074f8e84bc75f36b32b9eedc8e))
* **partners:** PartnerDrawer sobre EntityDrawer master de lectura (ADR-0170, lote A) ([051cbda](https://github.com/Patricoaa/ERPGrafico/commit/051cbdac5bf1e6051b6f6249d122ef7246f2cc90))
* **production:** BOMDrawer sobre EntityDrawer master con edit_lock y totales en el pie (ADR-0170, lote C) ([69e1132](https://github.com/Patricoaa/ERPGrafico/commit/69e113285ff81ae03f6af320a8603649231ec21a))
* **sales:** PosTerminalDrawer sobre EntityDrawer master con acciones únicas (ADR-0170, lote A) ([0afb387](https://github.com/Patricoaa/ERPGrafico/commit/0afb387421f9a1f5bc9c19e500f054f173a380cd))
* **tax:** FiscalMatchDrawer sobre EntityDrawer master con borrador en el pie (ADR-0170, fase 6) ([14abf99](https://github.com/Patricoaa/ERPGrafico/commit/14abf9905a6747d7f77aeaa620f59fe8e7a45155))
* **treasury:** CardPendingChargeDrawer sobre EntityDrawer catalog (ADR-0170, fase 6) ([f3158eb](https://github.com/Patricoaa/ERPGrafico/commit/f3158eb32335287f7b8413059cdff695af54bcb3))
* **treasury:** TerminalSaleDrawer sobre EntityDrawer record (ADR-0170, fase 6) ([eb12b63](https://github.com/Patricoaa/ERPGrafico/commit/eb12b6342538eb39bd5ba107a489f39ef253929d))
* **treasury:** TreasuryAccountDrawer sobre EntityDrawer master con acciones únicas (ADR-0170, lote C) ([37a0a11](https://github.com/Patricoaa/ERPGrafico/commit/37a0a11d2df5fef77a5de73b7fa3123e57b8547b))
* **users:** UserDrawer sobre EntityDrawer master con detalle por id (ADR-0170, lote B) ([6e6707d](https://github.com/Patricoaa/ERPGrafico/commit/6e6707d020358228576e130b974947cbe196c4a9))

### [0.4.29](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.28...v0.4.29) (2026-12-02)


### 📚 Documentation

* plan del piloto master (ContactDrawer) ([3390c5e](https://github.com/Patricoaa/ERPGrafico/commit/3390c5e8398395a8a8b7716127a19dfe634ec462))


### ✨ Features

* **contacts:** acciones de registro con una sola definición y detalle invalidado (ADR-0171) ([c2b9e55](https://github.com/Patricoaa/ERPGrafico/commit/c2b9e555153e003bb0796c4bdeb3652f815bfa35))
* **contacts:** ContactDrawer sobre EntityDrawer master (ADR-0170, fase 5 piloto) ([3ce8a94](https://github.com/Patricoaa/ERPGrafico/commit/3ce8a9446c0c4a03554f63dec8ff928742afa940))
* **contacts:** edit_lock en el detalle del contacto (ADR-0170) ([abd332f](https://github.com/Patricoaa/ERPGrafico/commit/abd332f98dadff95b176c91772d363833c2e2f4a))
* **drawers:** EntityDrawer acepta showOverlay; extrae tablas y esquema del contacto (ADR-0170) ([95478f4](https://github.com/Patricoaa/ERPGrafico/commit/95478f4c7c42fe1e7408713dcf70dbdf788e840e))


### 🧪 Testing

* **drawers:** el stub del registro lee contact (ADR-0170) ([40eab59](https://github.com/Patricoaa/ERPGrafico/commit/40eab5967bb32b43a472887ee910180003463219))


### 🐛 Bug Fixes

* **contacts:** selector por defecto bloqueado en vista, invalidación acotada al id y detalle en ajustes de empresa (ADR-0170) ([56dc17e](https://github.com/Patricoaa/ERPGrafico/commit/56dc17e1fd2e6a42de3038d853487257156f014b))
* **drawers:** relationsTab usa el padding global y el subtítulo del contacto lleva el nombre (ADR-0170) ([acdb5ad](https://github.com/Patricoaa/ERPGrafico/commit/acdb5ad4cebf2b9ad64e5288a82a2d09cddb5389))

### [0.4.28](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.27...v0.4.28) (2026-12-01)


### 📚 Documentation

* plan de acciones de registro unificadas ([#419](https://github.com/Patricoaa/ERPGrafico/issues/419)) y fase 4 de ADR-0170 ([f6d4184](https://github.com/Patricoaa/ERPGrafico/commit/f6d4184c0de78169de71bf9a262d4f36077df8af))


### ⚙️ Refactors

* **inventory:** bodega y UdM usan la definición única de acciones ([#419](https://github.com/Patricoaa/ERPGrafico/issues/419)) ([04929b8](https://github.com/Patricoaa/ERPGrafico/commit/04929b88e3f57fac78f41db76782b3bbb2fe84f0))


### ✨ Features

* **hr:** inasistencias sobre EntityDrawer (ADR-0170) ([b134def](https://github.com/Patricoaa/ERPGrafico/commit/b134defe560a6da00bba9984db5450fcd78ccd0e))
* **inventory:** categorías, categorías de UdM y atributos sobre EntityDrawer (ADR-0170) ([15f1193](https://github.com/Patricoaa/ERPGrafico/commit/15f1193a414903d669b40bf22f9b2729d8059007))
* **settings:** grupos y conceptos de nómina sobre EntityDrawer (ADR-0170) ([f91848c](https://github.com/Patricoaa/ERPGrafico/commit/f91848c65470a3df2ee84a8fb67b806141c9386b))
* **shared:** acciones de registro con una sola definición para fila y drawer (ADR-0171, [#419](https://github.com/Patricoaa/ERPGrafico/issues/419)) ([b09d824](https://github.com/Patricoaa/ERPGrafico/commit/b09d8245647b7e0d4d0aadb63e0ae82dcf2dd303))
* **treasury:** dispositivos, proveedores y líneas de crédito sobre EntityDrawer (ADR-0170) ([3cbba3d](https://github.com/Patricoaa/ERPGrafico/commit/3cbba3d2ee9432bd543630cca2978b57f2cd299e))


### 🚀 Maintenance

* retira drawers sin uso y fija la prueba de contrato catalog (ADR-0170) ([0188bbc](https://github.com/Patricoaa/ERPGrafico/commit/0188bbc48b84447ef06aae69b0895050bb7249cc))


### 🐛 Bug Fixes

* **drawers:** borrar no repide el detalle; riel de atributos; proveedores se archivan (ADR-0170) ([40ee5d0](https://github.com/Patricoaa/ERPGrafico/commit/40ee5d0c15ce3ba96a2d266a9ac6b9ac4e526d19))
* **drawers:** delete_* para eliminar, defaultAction con permisos, archivar sin cargar listas y menores de la revisión (ADR-0171) ([b189811](https://github.com/Patricoaa/ERPGrafico/commit/b189811b231e280181d81371a2751906883543a8))
* **drawers:** edit_lock solo en acciones del registro, formulario con el detalle y sin parpadeo de permiso (ADR-0170) ([2c0f684](https://github.com/Patricoaa/ERPGrafico/commit/2c0f6841332809ae0397011e66f12125db427082))

### [0.4.27](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.26...v0.4.27) (2026-12-01)


### 📚 Documentation

* **adr:** ADR-0170 marco único y arquetipos para drawers de entidades ([14f7cea](https://github.com/Patricoaa/ERPGrafico/commit/14f7ceafa7e5d078a834eaad41a18d3221754b55))
* **plan:** marco EntityDrawer + piloto catálogo ([7faae0c](https://github.com/Patricoaa/ERPGrafico/commit/7faae0c1183a7d80c6ce459659a36d323b408500))
* **spec:** marco único y arquetipos para drawers de entidades ([b601767](https://github.com/Patricoaa/ERPGrafico/commit/b601767d759b1c4fad8f433bab186318db062a57))


### ✨ Features

* **core:** edit_lock en el detalle de registros con EditPolicy (ADR-0170) ([946e68f](https://github.com/Patricoaa/ERPGrafico/commit/946e68f0e5065ae861bed9610851dcd0f8f2f76d))
* **drawer:** marco EntityDrawer con arquetipos (ADR-0170) ([dae8164](https://github.com/Patricoaa/ERPGrafico/commit/dae8164887177831863c16a2655bb53f0eea3c66))
* **drawer:** modo del drawer según permiso y edit_lock (ADR-0170) ([5de12f2](https://github.com/Patricoaa/ERPGrafico/commit/5de12f2153c423e8a2f8606255a70b1f3dc5de22))
* **inventory:** bodega sobre EntityDrawer, arquetipo catálogo (ADR-0170) ([3798c2c](https://github.com/Patricoaa/ERPGrafico/commit/3798c2c93d2e0209f6923ec01dbae4e62f269c09))
* **inventory:** unidad de medida sobre EntityDrawer (ADR-0170) ([772f87b](https://github.com/Patricoaa/ERPGrafico/commit/772f87ba789cb34a71693c26ff3be828daedaf9c))


### 🐛 Bug Fixes

* **drawers:** el detalle por id no pisa ediciones ni bloquea el drawer (ADR-0170) ([129bcbc](https://github.com/Patricoaa/ERPGrafico/commit/129bcbc0a8f193aa3ae4e885d820ad58e6d2acbb))

### [0.4.26](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.25...v0.4.26) (2026-12-01)


### 🚀 Maintenance

* **deps:** bump python from 3.13-slim to 3.15-slim in /backend ([a90f98a](https://github.com/Patricoaa/ERPGrafico/commit/a90f98a39889e196093d9fde617f3e63d241d6bd))

### [0.4.25](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.24...v0.4.25) (2026-12-01)


### ✨ Features

* **documents:** fase 3 de la salida documental — documentos comerciales y operativos (ADR-0169) ([6a1fcad](https://github.com/Patricoaa/ERPGrafico/commit/6a1fcadadb6f2391a8dd5198552e9bc01eb27ba1))
* **documents:** fase 4 de la salida documental — comprobantes, informes y liquidación (ADR-0169) ([60c218c](https://github.com/Patricoaa/ERPGrafico/commit/60c218cf31f07ea6e3d39e38001f2e6124106245))


### 🧪 Testing

* **documents:** material de OT con componente propio por línea ([9ca0215](https://github.com/Patricoaa/ERPGrafico/commit/9ca0215889ac844a9a2e0db63f3e1e11c4524d2d))


### 📚 Documentation

* **adr-0169:** ajustes de la implementación de la fase 3 ([fc2f83c](https://github.com/Patricoaa/ERPGrafico/commit/fc2f83ccf18574582321b828763d83c083d79986))
* **adr-0169:** ajustes de la implementación de la fase 4 ([8d0eb19](https://github.com/Patricoaa/ERPGrafico/commit/8d0eb196e808006053db9d393504f0e3ef56a6b5))


### 🚀 Maintenance

* **lint:** sacar usePOSSessions del ratchet no-unsafe (ya sin advertencias) ([4581e58](https://github.com/Patricoaa/ERPGrafico/commit/4581e58e8cb53dccab695992e2e386142cfdd2a1))

### [0.4.24](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.23...v0.4.24) (2026-12-01)


### ✨ Features

* **documents:** plantillas Corporativa, Clásica y Técnica, color de marca y Empresa → Documentos (ADR-0169 fase 2) ([9b6d1f4](https://github.com/Patricoaa/ERPGrafico/commit/9b6d1f4717176bccbefc476ae57b5278d0ae49e8))


### 🧪 Testing

* **contract:** allowlist del tamaño de hoja en la configuración documental (D1) ([bb41ab8](https://github.com/Patricoaa/ERPGrafico/commit/bb41ab8adb62711db2c18e37db04cb7e70a1b81f))

### [0.4.23](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.22...v0.4.23) (2026-12-01)


### ✨ Features

* remover ToolRail, mover herramientas a barra de pestañas, pestañas con solapa diagonal y modales consistentes ([8a8bf2f](https://github.com/Patricoaa/ERPGrafico/commit/8a8bf2f63ab7e86c652c9ce896a3088b06b570f5))

### [0.4.22](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.21...v0.4.22) (2026-12-01)


### ✨ Features

* **documents:** salida documental única con marco, bloques y plantilla Sobria (ADR-0169 fase 1) ([fb461c3](https://github.com/Patricoaa/ERPGrafico/commit/fb461c3310e0d4395d607d1a0abf032947567b96))


### 🧪 Testing

* **documents:** tipar el mock de getPdf (no-unsafe-return) ([63c5333](https://github.com/Patricoaa/ERPGrafico/commit/63c533335e79e021e61f92698c4b11a63b6d2bea))

### [0.4.21](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.20...v0.4.21) (2026-12-01)


### 🚀 Maintenance

* **print:** ADR-0169 fase 0 — retira PDF masivo de OT e impresión de datos maestros ([e3df963](https://github.com/Patricoaa/ERPGrafico/commit/e3df963bbff0de34c14166600a24389b9afc0463)), closes [#394](https://github.com/Patricoaa/ERPGrafico/issues/394)


### 📚 Documentation

* **adr-0169:** ajustes de la implementación de la fase 1 ([cd23de6](https://github.com/Patricoaa/ERPGrafico/commit/cd23de6afdc2f01d625fbf11b14cb9f1c64d52c5))
* **adr-0169:** ajustes de la implementación de la fase 2 ([f82a359](https://github.com/Patricoaa/ERPGrafico/commit/f82a35973c2ecac3278e4b57d6712fc2a55ab1cf))
* **adr:** ADR-0169 aceptado ([0edebf9](https://github.com/Patricoaa/ERPGrafico/commit/0edebf984bb25bc88c44d05df658d2453650401a))
* **adr:** ADR-0169 salida documental — marco, bloques y plantillas ([7f73037](https://github.com/Patricoaa/ERPGrafico/commit/7f7303748341d44dbf8fff81abab7ffd63a04cf8)), closes [#394](https://github.com/Patricoaa/ERPGrafico/issues/394) [#394](https://github.com/Patricoaa/ERPGrafico/issues/394)

### [0.4.20](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.19...v0.4.20) (2026-12-01)


### ⚡ Performance

* **ci,tests:** reduce PR test wall time ([0f3b6ac](https://github.com/Patricoaa/ERPGrafico/commit/0f3b6ac312cb3e6f714fef31701b4100f9e06b44))
* **ci:** skip coverage instrumentation on PR fast path ([78e13bf](https://github.com/Patricoaa/ERPGrafico/commit/78e13bf3f9b10f9234e0ce5f9b88966862038099))

### [0.4.19](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.18...v0.4.19) (2026-11-30)


### ✨ Features

* **navigation:** ADR-0168 PR 7 — el backend deja de emitir URLs de documento ([a3c25b6](https://github.com/Patricoaa/ERPGrafico/commit/a3c25b661c0df78c55d27b2aa6de1710bbe67f53))

### [0.4.18](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.17...v0.4.18) (2026-11-30)


### ✨ Features

* **navigation:** ADR-0168 PR 6 — limpieza del frontend ([158b8f1](https://github.com/Patricoaa/ERPGrafico/commit/158b8f1cb5b181e76138fe1378c2f4a4816e154c))

### [0.4.17](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.16...v0.4.17) (2026-11-30)


### ✨ Features

* **navigation:** ADR-0168 PR 5 — contabilidad, finanzas, RR.HH., contactos y ajustes ([af281b6](https://github.com/Patricoaa/ERPGrafico/commit/af281b64733ac2dad5b927302bae23438823bd21)), closes [#395](https://github.com/Patricoaa/ERPGrafico/issues/395)

### [0.4.16](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.15...v0.4.16) (2026-11-30)


### ✨ Features

* **navigation:** ADR-0168 PR 4 — tesorería sin ?selected ni ?action ([8e0d57e](https://github.com/Patricoaa/ERPGrafico/commit/8e0d57efa5df116b8663476524e65d0dd9f8bbaf)), closes [#395](https://github.com/Patricoaa/ERPGrafico/issues/395)

### [0.4.15](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.14...v0.4.15) (2026-11-30)


### ✨ Features

* **navigation:** ADR-0168 PR 2 — ventas y compras sobre useNavigator y ?open ([12019ab](https://github.com/Patricoaa/ERPGrafico/commit/12019ab6de06b04964a0878e3cbb0d2a774b002c)), closes [#395](https://github.com/Patricoaa/ERPGrafico/issues/395)
* **navigation:** ADR-0168 PR 3 — inventario y producción sin ?selected ([9447da6](https://github.com/Patricoaa/ERPGrafico/commit/9447da65da768acc5f62537a2b0876df9df664f3)), closes [#395](https://github.com/Patricoaa/ERPGrafico/issues/395)

### [0.4.14](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.13...v0.4.14) (2026-11-30)


### 🐛 Bug Fixes

* **documents:** el código de barras se imprime sin texto legible ([24196ce](https://github.com/Patricoaa/ERPGrafico/commit/24196ced06e1d4083d1e06feacd099a723db36e0))


### 🧪 Testing

* **documents:** el ticket imprime el código de barras sin texto legible ([be85af3](https://github.com/Patricoaa/ERPGrafico/commit/be85af343efb0e6d5dcc1d8e8a23be09fcfcd0ce))

### [0.4.13](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.12...v0.4.13) (2026-11-30)


### 📚 Documentation

* **adr:** ADR-0168 navegador único de documentos ([b9f759e](https://github.com/Patricoaa/ERPGrafico/commit/b9f759e4dfc3ddaff1f4c221ca0e7d86167310d6)), closes [#395](https://github.com/Patricoaa/ERPGrafico/issues/395)


### ✨ Features

* **navigation:** núcleo de ADR-0168 — useNavigator y enlace profundo ?open ([357a5f8](https://github.com/Patricoaa/ERPGrafico/commit/357a5f8476b686289e229415e2c63c12fd0bdcd9)), closes [#395](https://github.com/Patricoaa/ERPGrafico/issues/395)

### [0.4.12](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.11...v0.4.12) (2026-11-30)


### 🐛 Bug Fixes

* **pos:** el escaneo funciona sin foco en el buscador y no falla con productos sin código ([497a8a2](https://github.com/Patricoaa/ERPGrafico/commit/497a8a250543a40dc574f13be01ec9267c7a39d7))

### [0.4.11](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.10...v0.4.11) (2026-11-30)

### [0.4.10](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.9...v0.4.10) (2026-11-30)


### 🐛 Bug Fixes

* **production:** quitar «Ver OV» del menú de la ficha de OT ([1395b25](https://github.com/Patricoaa/ERPGrafico/commit/1395b250f49879dbd5be8f9de5da46e63c749235))
* **ui:** cursor pointer en los ítems inactivos del toggle group ([ff4da00](https://github.com/Patricoaa/ERPGrafico/commit/ff4da00a5f394ee7b18f249d6631c7eed4e5c3af))


### ✨ Features

* **documents:** Code 128 por defecto en los impresos, QR detrás de NEXT_PUBLIC_DOCUMENT_CODE_SYMBOLOGY ([3fd5389](https://github.com/Patricoaa/ERPGrafico/commit/3fd5389071f43153cba04f1d947daab47363663b))
* **production:** código Code 128 en el PDF de la OT, QR detrás de DOCUMENT_CODE_SYMBOLOGY ([e5b2aaf](https://github.com/Patricoaa/ERPGrafico/commit/e5b2aaf5e7da330d65542249a5ebe87683b0f90f))


### 📚 Documentation

* ADR-0167 Code 128 por defecto para códigos de documentos; QR configurable ([887b7d1](https://github.com/Patricoaa/ERPGrafico/commit/887b7d125e2fb482cb9f9eea45e5233e1ab7f933))


### 🚀 Maintenance

* **deps-dev:** bump jsdom from 29.1.0 to 31.0.1 in /frontend ([3af6a4b](https://github.com/Patricoaa/ERPGrafico/commit/3af6a4b49b0a1c584701d79e1c893d3fe3c44cd9))

### [0.4.9](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.8...v0.4.9) (2026-11-30)


### 🚀 Maintenance

* **deps-dev:** bump @types/node from 20.19.39 to 26.6.11 in /frontend ([d8fe7a4](https://github.com/Patricoaa/ERPGrafico/commit/d8fe7a43d582ee7d26ea95cc2ea03dd117d214da))
* **deps:** bump the npm-minor-patch group across 1 directory with 10 updates ([a34274f](https://github.com/Patricoaa/ERPGrafico/commit/a34274f927bdc43ae601342159cb85937a9a8af6))

### [0.4.8](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.7...v0.4.8) (2026-11-30)


### ✨ Features

* **documents:** abrir OT/OV escaneando su QR desde cualquier pantalla ([8fda220](https://github.com/Patricoaa/ERPGrafico/commit/8fda220e884ade2461b994884609dc26b6a42eea))
* **documents:** formato de código de escaneo ERP<código><id> ([05cf8ae](https://github.com/Patricoaa/ERPGrafico/commit/05cf8ae3c76ce2d18edec960893f73025b94d438))
* **orders:** QR de la OV en su impresión ([8cbd205](https://github.com/Patricoaa/ERPGrafico/commit/8cbd20502b729247aa33eb23d9c6123891c8b57b))
* **pos:** abrir la OV escaneando su QR y QR en el ticket ([cac58de](https://github.com/Patricoaa/ERPGrafico/commit/cac58dea570ac6b39eee987b4652de184e72d2d6))
* **production:** imprimir la OT desde su ficha ([d8b72c0](https://github.com/Patricoaa/ERPGrafico/commit/d8b72c0445074b26bddd8813cb9ae942ed68012b))
* **production:** QR de la OT con código de escaneo ([edd0189](https://github.com/Patricoaa/ERPGrafico/commit/edd0189ed564ffc8aacc64314997eb065defc753))


### 📚 Documentation

* apertura de documentos por escaneo QR (ADR-0166) ([39f69b5](https://github.com/Patricoaa/ERPGrafico/commit/39f69b58057ced9649dbe6d56d57dc0c260f31d6))
* **plan:** plan de implementación de QR internos ([527a59b](https://github.com/Patricoaa/ERPGrafico/commit/527a59bcd3f36d8c38e7b9ca9921b86f60528c8e))
* **spec:** diseño de QR internos para abrir OT/OV con lector USB ([c519f21](https://github.com/Patricoaa/ERPGrafico/commit/c519f21a640a31376e77d61239fdc5d9c50bd850))
* **spec:** QR de la OV en ticket POS y en impresión de la ficha ([a7a15b0](https://github.com/Patricoaa/ERPGrafico/commit/a7a15b05b3abcd5508fd3de1ea9fcf77c3a501da))


### 🐛 Bug Fixes

* **production:** lint del hook de impresión de OT ([3fd3c97](https://github.com/Patricoaa/ERPGrafico/commit/3fd3c974d054b218e7f609a3d85684e8db3cc863))
* **scan:** códigos ERP no registrados siguen como producto en el POS y el Enter del escaneo no llega al elemento enfocado ([b726af3](https://github.com/Patricoaa/ERPGrafico/commit/b726af3c9a8cbf8eefcd22b6e09ade48b0906c6f))
* **scan:** QR del ticket desde la factura del cobro, aviso de permiso, guarda de doble escaneo y checkbox no bloquea ([4aae885](https://github.com/Patricoaa/ERPGrafico/commit/4aae885aebc46e40d8e499edba03fe99bbdca6bd))

### [0.4.7](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.6...v0.4.7) (2026-11-30)


### 🚀 Maintenance

* **deps-dev:** bump eslint-plugin-boundaries in /frontend ([19e7da4](https://github.com/Patricoaa/ERPGrafico/commit/19e7da44e685af97d80e52c49496d33e14708112))
* **deps:** bump @hookform/resolvers from 5.2.2 to 7.0.9 in /frontend ([32f3249](https://github.com/Patricoaa/ERPGrafico/commit/32f3249a67db79282e16fc626b492b7213dea7f2))

### [0.4.6](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.5...v0.4.6) (2026-11-30)


### 🚀 Maintenance

* **deps:** bump the pip-minor-patch group in /backend with 3 updates ([77d5992](https://github.com/Patricoaa/ERPGrafico/commit/77d5992fa0628d25f51d4197f6db92dc456398df))

### [0.4.5](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.4...v0.4.5) (2026-11-30)


### ✨ Features

* **pricing:** la UI y los mensajes llaman «regla de precio» a los ajustes ([eee21cb](https://github.com/Patricoaa/ERPGrafico/commit/eee21cbdd856239fe95ad733036dcbe3079fe798))
* **ui:** presentación como toggle group segmentado y columnas en su propio menú (ADR-0165) ([09b7b03](https://github.com/Patricoaa/ERPGrafico/commit/09b7b03f128ea85b9ed46e66779d05d43c6e1345))

### [0.4.4](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.3...v0.4.4) (2026-11-30)


### 🐛 Bug Fixes

* **inventory:** abrir un producto existente no deja el formulario modificado ([b12aeb8](https://github.com/Patricoaa/ERPGrafico/commit/b12aeb80d9432db741fbee51264972a1e27c3bc1))

### [0.4.3](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.2...v0.4.3) (2026-11-30)


### ✨ Features

* **inventory:** precio de venta en un solo componente y sin vista de reglas (ADR-0164) ([1ad368a](https://github.com/Patricoaa/ERPGrafico/commit/1ad368a41d927d809e2413b5d68237d4c6fa500e))


### 🐛 Bug Fixes

* **inventory:** abrir un producto desde el listado carga su detalle ([430e362](https://github.com/Patricoaa/ERPGrafico/commit/430e362df7a5e6a566460da6e8a8e459502ea1ae))
* **pos:** Configurar pedido se deshabilita con líneas sin precio, igual que Venta rápida ([3edf31d](https://github.com/Patricoaa/ERPGrafico/commit/3edf31dca2b40675ddfcc10994bd301fabf3bdce))
* **pos:** la tarjeta de un producto no disponible ya no muestra el candado ([17005cd](https://github.com/Patricoaa/ERPGrafico/commit/17005cd46abf453e0cbdb5695ac20800e5b540ef))

### [0.4.2](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.1...v0.4.2) (2026-11-29)


### ✨ Features

* **selectors:** tarjetas y selectores leen list_price/price_mode ([#276](https://github.com/Patricoaa/ERPGrafico/issues/276)) ([8102e68](https://github.com/Patricoaa/ERPGrafico/commit/8102e681ddcd03787a8a863afe543b461e66f088))


### ⚙️ Refactors

* **types:** fuera sale_price*/is_dynamic_pricing; ALLOWED_FRONTEND vacía ([#276](https://github.com/Patricoaa/ERPGrafico/issues/276)) ([2d15bb5](https://github.com/Patricoaa/ERPGrafico/commit/2d15bb5bc5b9d8f04632db3fd93749561239733b))


### 🐛 Bug Fixes

* **inventory:** el editor muestra errores sin campo y expande filas nuevas por clave; el alta devuelve pricing ([#276](https://github.com/Patricoaa/ERPGrafico/issues/276)) ([2fc5813](https://github.com/Patricoaa/ERPGrafico/commit/2fc581351f4d368f6d000feed6ee1943388dae40))
* **pos:** sin fallback a sale_price; precio abierto por price_mode ([#276](https://github.com/Patricoaa/ERPGrafico/issues/276)) ([d1f4406](https://github.com/Patricoaa/ERPGrafico/commit/d1f4406484793f6e02388325c5cecd3faea14fee))
* **pricing:** ajuste fijo en 0 no se guarda ni se cobra; base normaliza su condición ([#276](https://github.com/Patricoaa/ERPGrafico/issues/276)) ([1372d06](https://github.com/Patricoaa/ERPGrafico/commit/1372d06339839cb39a5239442a3165ef6494f31a))
* **pricing:** la migración 0041 reporta productos sin unidad y cierra el historial ([#276](https://github.com/Patricoaa/ERPGrafico/issues/276)) ([c0e5ffe](https://github.com/Patricoaa/ERPGrafico/commit/c0e5ffeb318d254669410288acc91b544be6d721))


### 📚 Documentation

* **adr-0163:** fase 5 hecha y minors diferidos cerrados ([#276](https://github.com/Patricoaa/ERPGrafico/issues/276)) ([6a20c68](https://github.com/Patricoaa/ERPGrafico/commit/6a20c68002597b5d3486fe97e6d577c0c912b6b5))
* **plan:** fase 5 de [#276](https://github.com/Patricoaa/ERPGrafico/issues/276) — consumidores del frontend y minors diferidos ([e85afce](https://github.com/Patricoaa/ERPGrafico/commit/e85afceff5a124d9bbbb88380e4df8ec43298890))

### [0.4.1](https://github.com/Patricoaa/ERPGrafico/compare/v0.4.0...v0.4.1) (2026-11-29)


### 📚 Documentation

* **plan:** fase 4 de [#276](https://github.com/Patricoaa/ERPGrafico/issues/276) — ProductPriceEditor en el drawer de producto ([e9ab575](https://github.com/Patricoaa/ERPGrafico/commit/e9ab575928d2d7d6b4721fa9ee9a7790b1955780))


### ⚙️ Refactors

* **inventory:** PricingRuleFieldsSection compartida y PricingRuleDrawer pasa a inventory ([#276](https://github.com/Patricoaa/ERPGrafico/issues/276)) ([af3375c](https://github.com/Patricoaa/ERPGrafico/commit/af3375c0023aec7a2aa6cdb1f8a7b52ba53199ce))


### ✨ Features

* **errors:** aplicar errores de campo del backend con ruta anidada a RHF ([#276](https://github.com/Patricoaa/ERPGrafico/issues/276)) ([7abb1ed](https://github.com/Patricoaa/ERPGrafico/commit/7abb1ed4fff033de0a376cd8daca094445612d1d))
* **inventory:** listado y etiquetas leen list_price/price_mode; guardia sin archivos de producto ([#276](https://github.com/Patricoaa/ERPGrafico/issues/276)) ([972caa7](https://github.com/Patricoaa/ERPGrafico/commit/972caa791f8b614945076d60ca69206278b33dcf))
* **inventory:** ProductPriceEditor — base y ajustes en un solo tab y un solo submit ([#276](https://github.com/Patricoaa/ERPGrafico/issues/276)) ([58df874](https://github.com/Patricoaa/ERPGrafico/commit/58df874a026bd6aa019d74181559c5e0763160bd))
* **inventory:** schema y conversión de Product.pricing en el formulario ([#276](https://github.com/Patricoaa/ERPGrafico/issues/276)) ([6a095a5](https://github.com/Patricoaa/ERPGrafico/commit/6a095a5e7861883099f5885f97a7c2cae95a9318))
* **inventory:** variantes con base Hereda/Propio/Recargo vía pricing ([#276](https://github.com/Patricoaa/ERPGrafico/issues/276)) ([d228a2f](https://github.com/Patricoaa/ERPGrafico/commit/d228a2f53984315e88e83eafb9b03df48861b662))


### 🐛 Bug Fixes

* **inventory:** el drawer de producto no reescribe el precio de una variante ni desactiva ajustes que no leyó ([#276](https://github.com/Patricoaa/ERPGrafico/issues/276)) ([03c2122](https://github.com/Patricoaa/ERPGrafico/commit/03c2122d262aab5758bb7e22405518bb0af8b911))

## [0.4.0](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.221...v0.4.0) (2026-11-29)


### ⚠ BREAKING CHANGES

* **pricing:** Product sin columnas de precio de venta; se elimina ProductUoMPrice (#276)

### 📚 Documentation

* **pricing:** el spec fija la unidad de la base en Product.uom también en la migración ([#276](https://github.com/Patricoaa/ERPGrafico/issues/276)) ([1da5175](https://github.com/Patricoaa/ERPGrafico/commit/1da51759fd70e6c9721bef2fd446e4d334712155))


### 🐛 Bug Fixes

* **pricing:** variant_updates procesa solo id + pricing en esta fase ([#276](https://github.com/Patricoaa/ERPGrafico/issues/276)) ([1a867a8](https://github.com/Patricoaa/ERPGrafico/commit/1a867a89f589e19851e22d0cbb25df502ffca5ed))


### ⚡ Performance

* **pricing:** annotate_list_price lee cada BASE una vez por fila ([#276](https://github.com/Patricoaa/ERPGrafico/issues/276)) ([cfa3fa6](https://github.com/Patricoaa/ERPGrafico/commit/cfa3fa6fce425f8410ffd020c4a47c116db58e12))


### ⚙️ Refactors

* **pricing:** consumidores de backend leen precios desde reglas; se retiran endpoints de recargo y uom-prices ([#276](https://github.com/Patricoaa/ERPGrafico/issues/276)) ([70df2da](https://github.com/Patricoaa/ERPGrafico/commit/70df2da7ea4fccfaede22eae1167573a101c0fe4))


### ✨ Features

* **pricing:** el motor resuelve la base desde reglas BASE; OPEN y NoBasePrice explícitos ([#276](https://github.com/Patricoaa/ERPGrafico/issues/276)) ([03c477d](https://github.com/Patricoaa/ERPGrafico/commit/03c477d60f4b31cf185360abeeab8fbf875998b1))
* **pricing:** listado y detalle exponen list_price, price_mode y pricing ([#276](https://github.com/Patricoaa/ERPGrafico/issues/276)) ([33d5d52](https://github.com/Patricoaa/ERPGrafico/commit/33d5d52b04b042a69e5aa0e55eb950dd81eae40d))
* **pricing:** migración de precios de Product a reglas BASE con historial ([#276](https://github.com/Patricoaa/ERPGrafico/issues/276)) ([0799494](https://github.com/Patricoaa/ERPGrafico/commit/079949461d93b78b6b850ad05e0dc8d35cb31ae9))
* **pricing:** PricingRule.layer/base_mode con invariantes I1, I2 e I7 ([#276](https://github.com/Patricoaa/ERPGrafico/issues/276)) ([b5a57f7](https://github.com/Patricoaa/ERPGrafico/commit/b5a57f729a6f655d23c2c0b9b64ea485e3c715a8))
* **pricing:** Product sin columnas de precio de venta; se elimina ProductUoMPrice ([#276](https://github.com/Patricoaa/ERPGrafico/issues/276)) ([668a701](https://github.com/Patricoaa/ERPGrafico/commit/668a7011695b41b987a83e26fa7dde5c418d149b)), closes [#276-T7](https://github.com/Patricoaa/ERPGrafico/issues/276-T7)
* **pricing:** Product.pricing con upsert por diferencia e invariantes I3-I5 ([#276](https://github.com/Patricoaa/ERPGrafico/issues/276)) ([92f43f0](https://github.com/Patricoaa/ERPGrafico/commit/92f43f0df07d723006ca72e87ff90f1cb0f1b637))


### 🧪 Testing

* **pricing:** ci_gate de campos de precio en Product y contratos actualizados ([#276](https://github.com/Patricoaa/ERPGrafico/issues/276)) ([cb8e409](https://github.com/Patricoaa/ERPGrafico/commit/cb8e409a4785299509a3cda4adce5751ede560a0))
* **pricing:** variante INHERIT de plantilla sin base responde 409 ([#276](https://github.com/Patricoaa/ERPGrafico/issues/276)) ([94ff246](https://github.com/Patricoaa/ERPGrafico/commit/94ff2467427f6abac7932ea994df1f61ca9d9674))

### [0.3.221](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.220...v0.3.221) (2026-11-29)


### ✨ Features

* **pricing:** motor puro resolve_price con desempate determinista ([#276](https://github.com/Patricoaa/ERPGrafico/issues/276)) ([6092c90](https://github.com/Patricoaa/ERPGrafico/commit/6092c90f0f85dd819c35797644de17e140ec0554))


### ⚙️ Refactors

* **pricing:** línea y listado usan el mismo motor; corrige reglas de plantilla inactivas en listados ([#276](https://github.com/Patricoaa/ERPGrafico/issues/276)) ([89bc782](https://github.com/Patricoaa/ERPGrafico/commit/89bc782dce7df3083e36c5774b418d3d8f339a71))


### 🧪 Testing

* **pricing:** effective-sale-price responde 400 ante unidades incompatibles ([#276](https://github.com/Patricoaa/ERPGrafico/issues/276)) ([c43c6a7](https://github.com/Patricoaa/ERPGrafico/commit/c43c6a7f672c933dd37fb31ef1650701ef95ed1c))


### ⚡ Performance

* **pricing:** reutiliza la plantilla en caché al resolver una variante ([#276](https://github.com/Patricoaa/ERPGrafico/issues/276)) ([5b69d38](https://github.com/Patricoaa/ERPGrafico/commit/5b69d38b3ec30801a3e6bd321425e2c74325cb23))


### 📚 Documentation

* **adr:** ADR-0163 precio de venta como reglas de precio ([#276](https://github.com/Patricoaa/ERPGrafico/issues/276)) ([a92111f](https://github.com/Patricoaa/ERPGrafico/commit/a92111fab8bfdd7dafbb3b6a490702c216a352a6))
* **pricing:** diseño de unificación del precio de venta en reglas ([#276](https://github.com/Patricoaa/ERPGrafico/issues/276)) ([fe9e515](https://github.com/Patricoaa/ERPGrafico/commit/fe9e5150f9818ab6f48274cf9e1143f6f93974d2))
* **pricing:** plan de implementación fases 1-2 del motor único ([#276](https://github.com/Patricoaa/ERPGrafico/issues/276)) ([62bb7b2](https://github.com/Patricoaa/ERPGrafico/commit/62bb7b27e18c0e5cf859034dafa22dcb162b20f0))
* **pricing:** plan de la fase 3, backend en un solo corte ([#276](https://github.com/Patricoaa/ERPGrafico/issues/276)) ([87312bb](https://github.com/Patricoaa/ERPGrafico/commit/87312bb08a1eea91b665143bf8f7b8d57df5d95e))

### [0.3.220](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.219...v0.3.220) (2026-11-29)


### 🐛 Bug Fixes

* **pricing:** reglas de precio se desactivan en vez de borrarse ([#276](https://github.com/Patricoaa/ERPGrafico/issues/276)) ([1e13680](https://github.com/Patricoaa/ERPGrafico/commit/1e13680df57f62e69d8e0d96578a36ae8b6fcd09))

### [0.3.219](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.218...v0.3.219) (2026-11-28)


### ✨ Features

* **tools:** la calculadora de costos usa todo el ancho disponible ([59b46dd](https://github.com/Patricoaa/ERPGrafico/commit/59b46ddbc3967e7cfa4bb401cbd4ccd41959b43f))


### ⚙️ Refactors

* **layout:** POS y calculadora comparten SummaryPanelLayout ([38e71f7](https://github.com/Patricoaa/ERPGrafico/commit/38e71f793b0549a2ef54dde4e570c2dff8aaffd9))


### 🐛 Bug Fixes

* **design:** ToolRail entra en la allowlist de tintas Layer 1 (ADR-0162) ([273990d](https://github.com/Patricoaa/ERPGrafico/commit/273990d5b75eb0d63438adb990d3d9561eed27f9))
* **layout:** ajustes del riel de herramientas y del panel de módulos ([f4de2be](https://github.com/Patricoaa/ERPGrafico/commit/f4de2be107d05769ed2f3fa9db0e15ce267dc609))
* **tools:** la calculadora de costos toma las unidades del catálogo y recalcula el costo al cambiar de unidad ([644a05b](https://github.com/Patricoaa/ERPGrafico/commit/644a05b3f2d3f58d21a33e73b38659972587cc64))

### [0.3.218](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.217...v0.3.218) (2026-11-28)


### 🚀 Maintenance

* **deps-dev:** vitest 4 → 5 ([c8a6aa1](https://github.com/Patricoaa/ERPGrafico/commit/c8a6aa1d20f67ce3e14ded3799bb9fc97b7ada59)), closes [#369](https://github.com/Patricoaa/ERPGrafico/issues/369) [#368](https://github.com/Patricoaa/ERPGrafico/issues/368)

### [0.3.217](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.216...v0.3.217) (2026-11-28)


### 💅 Styling

* **search:** buscador universal con piezas del sistema ([1a4206d](https://github.com/Patricoaa/ERPGrafico/commit/1a4206d9dcfba1a7a18d53c2e3b9579ddfc9c490))


### ⚙️ Refactors

* **tools:** calculadora de costos como drawer overlay, fuera de pestañas ([3dee16e](https://github.com/Patricoaa/ERPGrafico/commit/3dee16e789de7d841dfcfb816d00444f590acfb4))


### ✨ Features

* **layout:** headers de módulo publican su configuración ([4c9ac84](https://github.com/Patricoaa/ERPGrafico/commit/4c9ac8459486a8a2b04c4dd8e2df839e99ae34e7))
* **layout:** overlays derechos se anclan junto al riel ([01663e6](https://github.com/Patricoaa/ERPGrafico/commit/01663e6f5eaccf30b867f3442efe70aefe2f8035))
* **layout:** riel derecho de herramientas ([9383b54](https://github.com/Patricoaa/ERPGrafico/commit/9383b54223a81a72a712f64aca41e15c85565c0b))
* **search:** abrir resultados como pestaña de registro ([cafd233](https://github.com/Patricoaa/ERPGrafico/commit/cafd233306534a26766e6ca457e0b905efee0783))
* **search:** búsqueda universal sin URLs y limitada a entidades con drawer ([9155185](https://github.com/Patricoaa/ERPGrafico/commit/9155185e1cab26dc30368f04ac4676e8a49f3d74))


### 📚 Documentation

* **plan:** riel derecho de herramientas ([1298b72](https://github.com/Patricoaa/ERPGrafico/commit/1298b7271e0209eb57dccd4b0dd785d1a6bde645))
* riel de herramientas (enmiendas ADR-0162/0101, contratos) ([545ee2b](https://github.com/Patricoaa/ERPGrafico/commit/545ee2bf3c0f0ac5d485f8c4dbfa90df87c50a26))
* **spec:** aclara anclaje de overlays junto al riel ([d6adce8](https://github.com/Patricoaa/ERPGrafico/commit/d6adce8c8580b4c1945c2ab82e6f1d6da028a5f0))
* **spec:** buscador abre resultados con openEntity ([69b97ec](https://github.com/Patricoaa/ERPGrafico/commit/69b97ece1a0cf1c4026d1ed49eef60a1af340168))
* **spec:** riel derecho de herramientas ([20dbcc7](https://github.com/Patricoaa/ERPGrafico/commit/20dbcc7178e085cd2b136b243d879b1554e98133))


### 🐛 Bug Fixes

* **layout:** capas y clics del riel bajo sus overlays; buscador sin resultados viejos ([eb5578b](https://github.com/Patricoaa/ERPGrafico/commit/eb5578bf4c12d0ea278c70883f3958835eb9a86f))
* **search:** el buscador universal no borra lo que se escribe ([47a896a](https://github.com/Patricoaa/ERPGrafico/commit/47a896abedcc89db65df386121a7b9450888193f))


### 🚀 Maintenance

* **deps:** bump lucide-react from 0.562.0 to 1.79.0 in /frontend ([#371](https://github.com/Patricoaa/ERPGrafico/issues/371)) ([dd9b321](https://github.com/Patricoaa/ERPGrafico/commit/dd9b3217eb4d5bf696596cd2b19227b9e442e92d))

### [0.3.216](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.215...v0.3.216) (2026-11-28)


### 🚀 Maintenance

* **deps:** bump python from 3.12-slim to 3.13-slim in /backend ([#365](https://github.com/Patricoaa/ERPGrafico/issues/365)) ([8a6d73b](https://github.com/Patricoaa/ERPGrafico/commit/8a6d73bb1cf9507be2393a1c1aa7d89775f3e9d5))
* **deps:** bump rust in /backend ([#366](https://github.com/Patricoaa/ERPGrafico/issues/366)) ([464d6bc](https://github.com/Patricoaa/ERPGrafico/commit/464d6bcdb791bd5a44eb9d91379fc77a8c0c6604))
* **deps:** bump the npm-minor-patch group across 1 directory with 2 updates ([#367](https://github.com/Patricoaa/ERPGrafico/issues/367)) ([f918811](https://github.com/Patricoaa/ERPGrafico/commit/f918811ce771e5bc8bb89bd31cb095f7aeb18457))

### [0.3.215](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.214...v0.3.215) (2026-11-28)


### ✨ Features

* **ux:** settings as modals — security module, GlobalSettingsModal, 6 per-module modals ([#372](https://github.com/Patricoaa/ERPGrafico/issues/372)) ([c1f247b](https://github.com/Patricoaa/ERPGrafico/commit/c1f247b44005ea3ac70e2de13f9cb577a720c1ca))

### [0.3.214](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.213...v0.3.214) (2026-11-28)


### 🚀 Maintenance

* **deps-dev:** eslint 9 → 10 ([ea277c5](https://github.com/Patricoaa/ERPGrafico/commit/ea277c53f668569e8085c5e433e86f2609580311)), closes [#370](https://github.com/Patricoaa/ERPGrafico/issues/370)

### [0.3.213](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.212...v0.3.213) (2026-11-28)


### 🚀 Maintenance

* **deps:** migra @tanstack/react-table 8 → 9 ([#311](https://github.com/Patricoaa/ERPGrafico/issues/311)) ([d90aad0](https://github.com/Patricoaa/ERPGrafico/commit/d90aad0b0912ea5dace711edda552953817abb59))

### [0.3.212](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.211...v0.3.212) (2026-11-27)


### 🐛 Bug Fixes

* **ui:** tooltip en acciones y analytics de toolbar, remueve separador y simplifica titulo payrolls ([74a85cf](https://github.com/Patricoaa/ERPGrafico/commit/74a85cffe7f26332573c7659a4fffbb0d004b715))

### [0.3.211](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.210...v0.3.211) (2026-11-27)


### 🐛 Bug Fixes

* **ui:** pagination controls sin fondo ni borde, hover transparente ([d8d5f68](https://github.com/Patricoaa/ERPGrafico/commit/d8d5f68ca289536d96e2718b31833ed5c78c55ac))

### [0.3.210](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.209...v0.3.210) (2026-11-27)


### ⚙️ Refactors

* **reports:** renombra BudgetVarianceView a BudgetVarianceReport ([38f12bf](https://github.com/Patricoaa/ERPGrafico/commit/38f12bf53aefe8740a1ea1bb2af45b2ecfb1e96d))
* **toolbar:** barra responsiva con fila de utilidades y acciones extra ([626947c](https://github.com/Patricoaa/ERPGrafico/commit/626947c4a5917a5d223690883d03ef314106db78))
* **toolbar:** migra acciones secundarias a extraActions ([8399111](https://github.com/Patricoaa/ERPGrafico/commit/83991116f975a681578cf38308e25454904cb5b0))


### 🧪 Testing

* **toolbar:** cubre acciones extra, borrador de Ajustes y useIsMobile ([722a1db](https://github.com/Patricoaa/ERPGrafico/commit/722a1dbdc9128ea4ced323704cda4ef5e1923b3c))

### [0.3.209](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.208...v0.3.209) (2026-11-27)


### 🐛 Bug Fixes

* **rcv:** quitar cupo interno de API keys y agregar vistas predefinidas ([afd052f](https://github.com/Patricoaa/ERPGrafico/commit/afd052f21eeab85a80c66d811637bc2de7b88fd4))

### [0.3.208](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.207...v0.3.208) (2026-11-27)


### 🐛 Bug Fixes

* **treasury:** la sincronización TUU corta recoge abonos tardíos ([02e1210](https://github.com/Patricoaa/ERPGrafico/commit/02e121036a485a5445b623a8b4122ab80e7c0e71))

### [0.3.207](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.206...v0.3.207) (2026-11-27)


### 🐛 Bug Fixes

* **ui:** cursor pointer en controles interactivos y shell sin bordes internos ([dadfcf7](https://github.com/Patricoaa/ERPGrafico/commit/dadfcf7e15168e9cfa05572c3d4e5a564515c20c))

### [0.3.206](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.204...v0.3.206) (2026-11-27)


### 🐛 Bug Fixes

* **shell:** activa con bg-card y sin margen lateral en la barra de trabajo ([aef1c25](https://github.com/Patricoaa/ERPGrafico/commit/aef1c25d51b7e21ba9f42ce29e0f4c339fae6a9d))
* **shell:** solapas sin bordes ni separación con estado inactivo más oscuro ([b7845dd](https://github.com/Patricoaa/ERPGrafico/commit/b7845dd793803f01d21b7289d3e542dfdc5e64ad))


### 💅 Styling

* **shell:** esquina superior derecha md en las solapas ([680b394](https://github.com/Patricoaa/ERPGrafico/commit/680b394bb53053dd9b04e481868280ec40235fee))

### [0.3.205](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.204...v0.3.205) (2026-11-27)


### 🐛 Bug Fixes

* **shell:** solapas sin bordes, separación ni margen lateral, esquina superior derecha `md`; activa con `bg-card` como las páginas e inactiva levemente más oscura

### [0.3.204](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.203...v0.3.204) (2026-11-27)


### ✨ Features

* **entity-view:** adopt CMYK accent in collection view tabs ([2c7e77f](https://github.com/Patricoaa/ERPGrafico/commit/2c7e77f0e567457659c320d8ef1d2fc18e523f7f))


### 🐛 Bug Fixes

* **ui:** remove outer border from viewport drawers ([4bf37a7](https://github.com/Patricoaa/ERPGrafico/commit/4bf37a7860be3f8b8a4a3f251fd0a519f8f1c155))
* **workflow:** add top padding to task inbox tab bar ([46d22cf](https://github.com/Patricoaa/ERPGrafico/commit/46d22cf7af1d79bc50e4b3db8f0f828c438c3bbf))
* **workflow:** align inbox card structure and click behavior ([87abc4d](https://github.com/Patricoaa/ERPGrafico/commit/87abc4de84630d0c691f67fc56fb2b236193afcf))
* **workflow:** fix task card pointer and remove approval footer ([209fb98](https://github.com/Patricoaa/ERPGrafico/commit/209fb984787ee6e5239adf91375ced7db65c45e7))
* **workflow:** improve task inbox card spacing and layout ([db1e421](https://github.com/Patricoaa/ERPGrafico/commit/db1e4213868ddb72610a64cca35603fbc5dd08b0))

### [0.3.203](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.202...v0.3.203) (2026-11-27)


### 🐛 Bug Fixes

* **shell:** acordeón en todos los módulos del primer nivel y ajustes del panel (ADR-0162 enmienda 1) ([886635e](https://github.com/Patricoaa/ERPGrafico/commit/886635eb239ef017658974f05efaccf5e99bdcd9))

### [0.3.202](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.201...v0.3.202) (2026-11-27)


### ✨ Features

* **shell:** sidebar único con empresa y módulos como primer nivel (ADR-0162) ([a944535](https://github.com/Patricoaa/ERPGrafico/commit/a9445358eb800686df5282b498e09300dad5ac8f))

### [0.3.201](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.200...v0.3.201) (2026-11-27)


### ✨ Features

* **inbox:** overlay bloqueante a pantalla completa desde la derecha ([101e56c](https://github.com/Patricoaa/ERPGrafico/commit/101e56ceb5ee868535186cef1a89bb7a120e1610))


### 🐛 Bug Fixes

* **billing:** notas de crédito asignan precio al seleccionar producto en paso 1 ([97bef3b](https://github.com/Patricoaa/ERPGrafico/commit/97bef3b98493a61a6a5b6ffc99d0c71bbfaa0bcb))

### [0.3.200](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.198...v0.3.200) (2026-11-26)


### 🧪 Testing

* cerrar gaps de cobertura del PR ([a2d7fde](https://github.com/Patricoaa/ERPGrafico/commit/a2d7fdeceef3fb19ded326bd42365003837d7d3c))
* **e2e:** cubrir rutas canónicas y pestañas de presupuesto/liquidación ([f57af80](https://github.com/Patricoaa/ERPGrafico/commit/f57af80117cbdca308a909532218cf05e452ab1e))


### ✨ Features

* **finance:** lista de presupuestos en servidor y pestaña de ejecución ([92bfee8](https://github.com/Patricoaa/ERPGrafico/commit/92bfee84186fd997e95ba18bd73567e8c689459c))
* **finance:** versus presupuestario con la barra de colección y el periodo en la URL ([10f0aef](https://github.com/Patricoaa/ERPGrafico/commit/10f0aeff34159ffda3cb87111d9091f31a89b44c))
* **hr:** liquidaciones se abren como pestaña de registro ([0833f9a](https://github.com/Patricoaa/ERPGrafico/commit/0833f9ae90d954294d1602c7445fdb799b2c76d9))


### 🐛 Bug Fixes

* **analytics:** márgenes en los modales y retiro del contador de resultados ([8378f3a](https://github.com/Patricoaa/ERPGrafico/commit/8378f3a4052d3faa9bb2651766883dddc0b95228))
* **entity-view:** enviar ambos parámetros en filtros de rango ([0ff39f9](https://github.com/Patricoaa/ERPGrafico/commit/0ff39f991554d7c2a793c54ad63a3cf6f5aa5f43))
* **inventory:** quitar el padding doble del modal de análisis de producto ([324908f](https://github.com/Patricoaa/ERPGrafico/commit/324908f0f67e7673c4dda8bb093171d35490426c))
* pre-landing review fixes ([8094980](https://github.com/Patricoaa/ERPGrafico/commit/80949807ae6e0c9ae6aaef3d03536d24763e8ce7))


### 🚀 Maintenance

* bump version and changelog (v0.3.199) ([634dbc2](https://github.com/Patricoaa/ERPGrafico/commit/634dbc2a46019eb673681f353dcc45fc0accda1c))
* **ci:** ordenar imports (ruff I001) y retirar BudgetVarianceView de la baseline no-unsafe ([e2a4dd9](https://github.com/Patricoaa/ERPGrafico/commit/e2a4dd9c63297fb7c4ee81f24abe93a778b967a5))


### 📚 Documentation

* aceptar ADR-0152 y sincronizar rutas canónicas ([db96a7b](https://github.com/Patricoaa/ERPGrafico/commit/db96a7bf9087dc13e72ef2f6fb5c03622e70dcad))
* update project documentation for v0.3.199 ([5dd6e37](https://github.com/Patricoaa/ERPGrafico/commit/5dd6e3796a34004a6ad8f81b632ea4d9852e9c16))

### [0.3.199](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.198...v0.3.199) (2026-11-26)


### ✨ Features

* **finance,hr:** el listado de presupuestos filtra y ordena en servidor, abre la ejecución como pestaña y las liquidaciones se abren desde el registro
* **finance:** el versus presupuestario lleva presupuesto, mes y año en la URL, ofrece todas las páginas de presupuestos y exporta el CSV del periodo
* **tests:** las rutas canónicas y las pestañas de presupuesto/liquidación quedan cubiertas de extremo a extremo

### 🐛 Bug Fixes

* **entity-view:** los filtros de rango conservan los dos parámetros al navegar
* **finance:** el versus no vuelve al primer presupuesto tras restablecer y el CSV neutraliza celdas que parecen fórmulas
* **accounting:** las fechas inválidas en el listado de presupuestos responden 400 en lugar de ignorarse
* **inventory,analytics:** corregir el padding del modal de análisis y los márgenes de los modales

### ⚙️ Refactors

* **docs:** ADR-0152 aceptado, rutas canónicas sincronizadas y contrato de informes con parámetros en la URL

### ✅ Tests

* cerrar los gaps de cobertura de la barra de colección y las vistas de finanzas/liquidaciones

### 🔧 Infrastructure

* ordenar imports y retirar la vista del versus de la baseline de código no seguro


### [0.3.198](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.197...v0.3.198) (2026-11-26)


### 🐛 Bug Fixes

* **test:** sacar PurchaseOrderModal y SplitAllocationDialog de ADHOC_TABLE_ALLOWLIST ([7707add](https://github.com/Patricoaa/ERPGrafico/commit/7707addab0c83fd40310d0aeb9a3c414b120f9ce)), closes [#350](https://github.com/Patricoaa/ERPGrafico/issues/350) [#349](https://github.com/Patricoaa/ERPGrafico/issues/349)

### [0.3.197](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.196...v0.3.197) (2026-11-26)


### ⚙️ Refactors

* listas de solo lectura sobre entity-view; el contrato ya no marca las filas de FormLineItemsTable ([a8b998e](https://github.com/Patricoaa/ERPGrafico/commit/a8b998eda26aedeb927df1d0ea74331118c0f7fe))

### [0.3.196](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.195...v0.3.196) (2026-11-26)


### ⚙️ Refactors

* **purchasing,finance:** orden de compra y distribución de un movimiento sobre FormLineItemsTable ([b983900](https://github.com/Patricoaa/ERPGrafico/commit/b983900d2996f8947080cc8fd55d8a8e2c2231d2)), closes [#349](https://github.com/Patricoaa/ERPGrafico/issues/349)

### [0.3.195](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.194...v0.3.195) (2026-11-26)


### ⚙️ Refactors

* **partners:** asignación del wizard de distribución sobre EditableCollection ([7708333](https://github.com/Patricoaa/ERPGrafico/commit/77083335d027a25b1d6637c88e19e40e94599a1f))

### [0.3.194](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.193...v0.3.194) (2026-11-26)


### ✨ Features

* **entity-view:** numpad en modo táctil para EditableCollection; despacho parcial del checkout de venta migrado ([1e4b2f6](https://github.com/Patricoaa/ERPGrafico/commit/1e4b2f68d96163b935b91fbba85409017b5b5cdc))

### [0.3.193](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.192...v0.3.193) (2026-11-26)


### ⚙️ Refactors

* **orders,partners:** logística de notas, pago masivo y movilización de utilidades sobre EditableCollection ([110eab3](https://github.com/Patricoaa/ERPGrafico/commit/110eab3248872599cd0327495f996c0df2663c2b))

### [0.3.192](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.191...v0.3.192) (2026-11-26)


### ✨ Features

* **entity-view:** celdas de opción y fecha en EditableCollection; logística de notas y recepción de compras migradas ([09614e2](https://github.com/Patricoaa/ERPGrafico/commit/09614e22f0ac90942f49e052f80147c0e7172b25))

### [0.3.191](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.190...v0.3.191) (2026-11-26)


### ⚙️ Refactors

* **finance:** estados financieros sobre entity-view; se retira ReportTable ([31c657a](https://github.com/Patricoaa/ERPGrafico/commit/31c657a7d719e33d447f10436bc638b646092b67))


### 🐛 Bug Fixes

* **finance:** claves únicas en el flujo de caja; vencimientos y auditoría sobre entity-view ([473e3c8](https://github.com/Patricoaa/ERPGrafico/commit/473e3c81fffcbed197a54c32bf9f070bea309b55))

### [0.3.190](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.189...v0.3.190) (2026-11-26)


### ⚙️ Refactors

* **entity-view:** retirar GROUP_ROW_LIMIT — agrupación en servidor también para valores derivados ([a46464d](https://github.com/Patricoaa/ERPGrafico/commit/a46464d7bcf10f2fcd5a55f85c59d050a34bae72))

### [0.3.189](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.188...v0.3.189) (2026-11-26)


### ✨ Features

* **shared:** ADR-0160 — PeriodPicker y ReportToolbar como barra de comandos ([9984a99](https://github.com/Patricoaa/ERPGrafico/commit/9984a9936eb5a64426e628f7d0de7c2985698a31))

### [0.3.188](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.187...v0.3.188) (2026-11-26)


### ✨ Features

* **entity-view:** «Aplicar · N resultados» en filtros multi con conteos (ADR-0158 §5) ([e5de35f](https://github.com/Patricoaa/ERPGrafico/commit/e5de35f370b0de8539099a7aed530eac25f8f69e))

### [0.3.187](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.186...v0.3.187) (2026-11-26)


### 🚀 Maintenance

* **entity-view:** retirar el sistema de campos legado y las fábricas de columnas ([5ec5e97](https://github.com/Patricoaa/ERPGrafico/commit/5ec5e97b995d648a3a8cbac330c4be16a463bed5))

### [0.3.186](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.185...v0.3.186) (2026-11-26)


### 🚀 Maintenance

* **ADR-0158 E5:** retira AnalyticsPanel (Drawer) y useGroupByPagination sin uso ([f210923](https://github.com/Patricoaa/ERPGrafico/commit/f21092388f98c1883c0f1e2cceb7032ce77b8873))


### ✨ Features

* **entity-view:** selección controlada, tono de fila, arrastrar y soltar y elección en el dock (ADR-0159); conciliación y mapeo de cuentas migran ([d8d733a](https://github.com/Patricoaa/ERPGrafico/commit/d8d733a4ad3c1c3b21068bbd0b5221517408bee1))


### ⚙️ Refactors

* **finance:** retira el unifiedSearchDef de conciliación (ya sin uso) ([69c624b](https://github.com/Patricoaa/ERPGrafico/commit/69c624b13a046c892826557dbfcf86602470babe))
* **shared:** retira DataTable, DataTableToolbar, FacetedFilter y DataTableColumnToggle (ADR-0158 E5, ADR-0159) ([8d00b4b](https://github.com/Patricoaa/ERPGrafico/commit/8d00b4ba625d226951221a4683502d9ca02886f5))
* **shared:** UnifiedSearchBar queda como caja de búsqueda de la barra de comandos ([9fd926c](https://github.com/Patricoaa/ERPGrafico/commit/9fd926cd5278e4f7ae36ed310e236fe5d9a6d343))


### 📚 Documentation

* cierre de la etapa 5 de ADR-0158 y ADR-0159 (contratos de colección y barra) ([196542f](https://github.com/Patricoaa/ERPGrafico/commit/196542f175dadb861f892e01004ffee188a4e299))


### 🧪 Testing

* **finance:** modal de mapeo de cuentas sobre entity-view (categoría guardada y asignación desde el dock) ([446747d](https://github.com/Patricoaa/ERPGrafico/commit/446747d24f0efde4294c38790b84de89bf84aaef))

### [0.3.185](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.184...v0.3.185) (2026-11-26)


### ⚙️ Refactors

* **finance:** vista previa de importación de cartola sin DataTable ([9be201f](https://github.com/Patricoaa/ERPGrafico/commit/9be201f7f4d63ed575978e8a6dc2cd5869a5c3fd))
* **pos:** selector de borradores sobre entity-view (retira DataTable) ([4754c97](https://github.com/Patricoaa/ERPGrafico/commit/4754c97ba6a4bb0a56c183dc7b729ca757c888e1))


### 🧪 Testing

* **entity-view:** ratchets al día tras retirar DataTable de borradores POS e importación de cartola ([4d40540](https://github.com/Patricoaa/ERPGrafico/commit/4d40540127a651cf94c222474d49d8b8c4453048))
* **pos:** mock de getDrafts tipado (lint no-unsafe-return) ([1907b72](https://github.com/Patricoaa/ERPGrafico/commit/1907b72927ddd202dab850eb084196099cf3ebab))

### [0.3.184](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.183...v0.3.184) (2026-11-26)


### ✨ Features

* **entity-view:** urlPrefix en useCollectionQuery / useUnifiedSearch; retira el adaptador ([73e182e](https://github.com/Patricoaa/ERPGrafico/commit/73e182ed0c6c1a67a392db8039b79a0dd3c5033f))


### ⚙️ Refactors

* actividad de sesión POS y pestañas del socio con barra de comandos embebida ([1555dca](https://github.com/Patricoaa/ERPGrafico/commit/1555dca1a2684108c658a5f6da71e391b3a99238))
* **finance:** detalle de cartola con barra de comandos embebida ([b954b1e](https://github.com/Patricoaa/ERPGrafico/commit/b954b1e657f88d3fbb1e57a7c70fd4f98254a577))
* libro mayor (contabilidad y finanzas) y detalle de conteo con barra de comandos embebida ([b5e5153](https://github.com/Patricoaa/ERPGrafico/commit/b5e5153f053c096088c9b229809cdd566ef965b1))


### 💅 Styling

* **pos:** ampliar SalesOrdersModal a tamaño 2xl ([56c9484](https://github.com/Patricoaa/ERPGrafico/commit/56c9484c51ac41dcc2d6d68405a2ede55b509333))


### 🐛 Bug Fixes

* restaura unifiedSearchDef de conciliación (lo usa ReconciliationPanel en esta rama) ([ff2a76a](https://github.com/Patricoaa/ERPGrafico/commit/ff2a76aa88fdbb5a918935d0c23482267395d51f))

### [0.3.183](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.182...v0.3.183) (2026-11-26)


### 🐛 Bug Fixes

* **tax:** grupos fiscales creados en orden de factura (desempate determinista) ([bb4afca](https://github.com/Patricoaa/ERPGrafico/commit/bb4afca5c527abbae15fd6c9f450e8bb9f0e250f))

### [0.3.182](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.181...v0.3.182) (2026-11-26)


### ✨ Features

* lista unificada de despachos/recepciones paginada y agrupada en servidor (ADR-0158 §7) ([10fa2b7](https://github.com/Patricoaa/ERPGrafico/commit/10fa2b7c957c4402f67aecae1a435be701a8eabc))

### [0.3.181](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.180...v0.3.181) (2026-11-26)


### 📚 Documentation

* **ADR-0158:** contratos al día con la barra de colección, groups/ y facets/ ([6c01c0b](https://github.com/Patricoaa/ERPGrafico/commit/6c01c0b45d13d288c7a87d2ee644bb6d0abb11b4))

### [0.3.180](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.179...v0.3.180) (2026-11-26)


### 🐛 Bug Fixes

* **lint:** import de core.mixins envuelto (ratchet Ruff) ([9582a0b](https://github.com/Patricoaa/ERPGrafico/commit/9582a0b9828d459f3f0a2cf1a669637241305da8))


### ✨ Features

* conteos de facets/ en logística y órdenes de compra (ADR-0158 §8) ([5f18dca](https://github.com/Patricoaa/ERPGrafico/commit/5f18dcad84c31fe902b846b9b0c578782a5e337b))
* conteos por opción en filtros (facets/, ADR-0158 §8) — piloto órdenes de venta ([d7eb91c](https://github.com/Patricoaa/ERPGrafico/commit/d7eb91ca3677403f038f1fee79587fb1a0dc0fbe))
* total por vista en las pestañas (facets/?views=, ADR-0158 §8) ([bc16100](https://github.com/Patricoaa/ERPGrafico/commit/bc1610069e9e8d45bf2cf877593712854dc2ec56))

### [0.3.179](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.178...v0.3.179) (2026-11-26)


### ✨ Features

* agrupación en servidor (ADR-0158 §7) en facturas y notas de venta y compra ([8a8413c](https://github.com/Patricoaa/ERPGrafico/commit/8a8413c5949e4669bcd61f99706ae02f1aa3c009))
* agrupación en servidor (ADR-0158 §7) en inventario, tesorería y asientos ([7826af3](https://github.com/Patricoaa/ERPGrafico/commit/7826af311160c867ec4012b04bb6012eb75819bb))
* agrupación en servidor (ADR-0158 §7) en órdenes de compra y OTs ([c992dfc](https://github.com/Patricoaa/ERPGrafico/commit/c992dfcd5f2944c9e1e1fee6c95841821e52ed8f))


### 🐛 Bug Fixes

* **lint:** imports de agrupación sin nuevos hallazgos de Ruff (ratchet 329) ([075127b](https://github.com/Patricoaa/ERPGrafico/commit/075127bc3bf9527e3136cca72d5717052f3bac01))

### [0.3.178](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.177...v0.3.178) (2026-11-25)


### ✨ Features

* agrupación en servidor (ADR-0158 §7) en despachos, recepciones y devoluciones ([9cfbfa1](https://github.com/Patricoaa/ERPGrafico/commit/9cfbfa128a1eeeb8a94752b0610659183812ba07))

### [0.3.177](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.176...v0.3.177) (2026-11-25)


### ✨ Features

* **core:** endpoint groups/ de ADR-0158 §7 con piloto en órdenes de venta ([21db1ef](https://github.com/Patricoaa/ERPGrafico/commit/21db1ef9be2a4c71ac84ed16bbb6c7f6718e111a))
* **entity-view:** agrupación en servidor de ADR-0158 §7 con piloto en órdenes de venta ([3c26478](https://github.com/Patricoaa/ERPGrafico/commit/3c26478e7b8806867c8ecdc094ea4e63ab7d7747))


### 📚 Documentation

* **collection-toolbar:** groups/ de la etapa 4 — params por grupo, etiquetas y piloto ([675cbfa](https://github.com/Patricoaa/ERPGrafico/commit/675cbfa89c4022db7d75847aea93b1d941f648bd))

### [0.3.176](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.175...v0.3.176) (2026-11-25)


### 🧪 Testing

* **contacts:** el mock de entity-view expone useCollectionQuery ([9af4c1c](https://github.com/Patricoaa/ERPGrafico/commit/9af4c1c6ff242506cc4cb52aa5b100a16bc333ef))


### ✨ Features

* **accounting:** oleada 3d-6 de ADR-0158 — contabilidad en la barra de comandos ([5df0153](https://github.com/Patricoaa/ERPGrafico/commit/5df0153c7e2475aa418ba6d06c4e9bbe85b10965))
* **billing:** resto de ADR-0158 — facturas de venta y compra y notas de compra en la barra de comandos ([21fb49d](https://github.com/Patricoaa/ERPGrafico/commit/21fb49d0b06c449b3d13923ecf62d817e869d0e3))
* **contacts:** resto de ADR-0158 — contactos en la barra de comandos ([68a790f](https://github.com/Patricoaa/ERPGrafico/commit/68a790fa1837d7988180b98fc6a9c0afc6a86ded))
* **credits:** resto de ADR-0158 — cartera, historial y lista negra en la barra de comandos ([5659c84](https://github.com/Patricoaa/ERPGrafico/commit/5659c847979ce9c4ac99f539ad4c8dc8f7bb86bf))
* **entity-view:** oleada 3d-2 de ADR-0158 — modo cliente de useCollectionQuery ([83536f3](https://github.com/Patricoaa/ERPGrafico/commit/83536f3d6f3fb6ef94116c42630695fb9e42338c))
* **finance:** resto de ADR-0158 — cartolas en la barra de comandos ([a75bee0](https://github.com/Patricoaa/ERPGrafico/commit/a75bee0dd3c104a6a509d828be1452d563cd509e))
* **hr:** resto de ADR-0158 — RR.HH. en la barra de comandos ([160d859](https://github.com/Patricoaa/ERPGrafico/commit/160d8596d41a49c5d67b0c28e064dac1938772bd))
* **inventory:** oleada 3d-3 de ADR-0158 — inventario en la barra de comandos ([8a9879b](https://github.com/Patricoaa/ERPGrafico/commit/8a9879b0a5f127d50ea8b3319b8967fe106ae412))
* **partners:** resto de ADR-0158 — socios y distribuciones en la barra de comandos ([073593b](https://github.com/Patricoaa/ERPGrafico/commit/073593b18006b2d2cb7ee7913f1cd26e32340302))
* **production:** resto de ADR-0158 — producción en la barra de comandos ([1862701](https://github.com/Patricoaa/ERPGrafico/commit/1862701c5f4f548a13f3a20241fb8b3e87366fa7))
* **sales,purchasing:** oleada 3d-1 de ADR-0158 — ventas y compras en la barra de comandos ([1b37b98](https://github.com/Patricoaa/ERPGrafico/commit/1b37b985f4f22c40a19d5124be8de5c3b5def8df))
* **settings:** resto de ADR-0158 — configuración en la barra de comandos ([90344bc](https://github.com/Patricoaa/ERPGrafico/commit/90344bc0f20b31379648e4f933b219172f2f97b4))
* **tax:** resto de ADR-0158 — cuadre y declaraciones en la barra de comandos ([49805e1](https://github.com/Patricoaa/ERPGrafico/commit/49805e184a563bdd04137b48ec2fde9222094934))
* **treasury:** oleada 3d-4 de ADR-0158 — tesorería en la barra de comandos (parte 1) ([47cfb5b](https://github.com/Patricoaa/ERPGrafico/commit/47cfb5b692b86b8663594c4727c5a824c5698900))
* **treasury:** oleada 3d-5 de ADR-0158 — tesorería en la barra de comandos (parte 2) ([0c01d1d](https://github.com/Patricoaa/ERPGrafico/commit/0c01d1d1eb147b75066e753cc34d7e469b81e24d))


### 🚀 Maintenance

* **treasury:** quita isAggregate sin uso tras la oleada 3d-5 ([bd3dded](https://github.com/Patricoaa/ERPGrafico/commit/bd3dded5c47ac9f13bd4eaf9c622bae674cf8247))


### 📚 Documentation

* **collection-toolbar:** etapa 3 de ADR-0158 completa ([1979699](https://github.com/Patricoaa/ERPGrafico/commit/1979699f3cb55dc78733af6d8ac12a315266e433))

### [0.3.175](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.174...v0.3.175) (2026-11-25)


### ✨ Features

* **sales:** etapa 3c de ADR-0158 — piloto en órdenes de venta y analítica con alcance ([d14e87a](https://github.com/Patricoaa/ERPGrafico/commit/d14e87a7c6db97e15e0449b8efc818b61cfa80ab))

### [0.3.174](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.173...v0.3.174) (2026-11-25)


### ✨ Features

* **entity-view:** etapa 3b de ADR-0158 — barra de comandos ([55ca5df](https://github.com/Patricoaa/ERPGrafico/commit/55ca5dfd5dca2067c143348b35dfc7a871560509))

### [0.3.173](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.172...v0.3.173) (2026-11-25)


### ✨ Features

* **entity-view:** etapa 3a de ADR-0158 — entity.query y useCollectionQuery ([ecedc31](https://github.com/Patricoaa/ERPGrafico/commit/ecedc317e456413e80d092fa8c36fe2361578518))


### 📚 Documentation

* **contracts:** barra de colección — ajustes de la etapa 3a ([3bcd00e](https://github.com/Patricoaa/ERPGrafico/commit/3bcd00e5b8fa9315f7f29212db7ad6316a8b51fe))

### [0.3.172](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.171...v0.3.172) (2026-11-25)


### ✨ Features

* **analytics:** etapa 2 de ADR-0158 — analítica en modal ([3fab06e](https://github.com/Patricoaa/ERPGrafico/commit/3fab06e164266f36a2db90d845a90d1e23edcb0c))

### [0.3.171](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.170...v0.3.171) (2026-11-25)


### ✨ Features

* **search:** etapa 1 de ADR-0158 — fila de filtros aplicados y exportar en menú ([3cc5074](https://github.com/Patricoaa/ERPGrafico/commit/3cc50746033e3e78825ec6bb22fce596827e4414))

### [0.3.170](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.169...v0.3.170) (2026-11-25)


### 📚 Documentation

* **adr:** 0158 barra de colección unificada ([d312461](https://github.com/Patricoaa/ERPGrafico/commit/d3124618544c7f7b3660582e8d14474c8a1b8093))
* **contracts:** etapa 0 de ADR-0158 — contrato de barra de colección ([1d9ffca](https://github.com/Patricoaa/ERPGrafico/commit/1d9ffcae3b89b8dc215286bf50332896568b1682))

### [0.3.169](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.168...v0.3.169) (2026-11-25)


### 🚀 Maintenance

* **deps:** Node 24 → 26 en la imagen del frontend y en CI ([4d30e0a](https://github.com/Patricoaa/ERPGrafico/commit/4d30e0a81142e3eabc0a8cf20f7de69ca6dd88ef)), closes [#296](https://github.com/Patricoaa/ERPGrafico/issues/296)


### 🧪 Testing

* **frontend:** desactiva el localStorage nativo de Node en los workers de vitest ([6251b1f](https://github.com/Patricoaa/ERPGrafico/commit/6251b1f4127c7cebecc28f23fc03dcd77272ff80))

### [0.3.168](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.167...v0.3.168) (2026-11-25)


### 🚀 Maintenance

* **deps-dev:** bump the npm-minor-patch group across 1 directory with 4 updates ([2dc9e48](https://github.com/Patricoaa/ERPGrafico/commit/2dc9e48b472b72b3e5bce0e30d84022054f894bc))

### [0.3.167](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.166...v0.3.167) (2026-11-25)


### 🚀 Maintenance

* **deps:** lote frontend — minor/patch (46), react-day-picker 10, @sentry/nextjs 11 ([e073800](https://github.com/Patricoaa/ERPGrafico/commit/e07380063aeae31b9ea477e96eb70a929458a88b)), closes [#300](https://github.com/Patricoaa/ERPGrafico/issues/300) [#305](https://github.com/Patricoaa/ERPGrafico/issues/305) [#304](https://github.com/Patricoaa/ERPGrafico/issues/304) [#301](https://github.com/Patricoaa/ERPGrafico/issues/301) [#300](https://github.com/Patricoaa/ERPGrafico/issues/300) [#305](https://github.com/Patricoaa/ERPGrafico/issues/305) [#304](https://github.com/Patricoaa/ERPGrafico/issues/304)


### 🧪 Testing

* **inventory:** ToggleGroup de selección única es radiogroup con Radix nuevo ([e28e84d](https://github.com/Patricoaa/ERPGrafico/commit/e28e84d5474b64bec0cda5f823c4133d24bfdc04))

### [0.3.166](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.165...v0.3.166) (2026-11-25)


### 🚀 Maintenance

* **deps:** bump pandas in /backend in the pip-minor-patch group ([942c2e1](https://github.com/Patricoaa/ERPGrafico/commit/942c2e13627376b72871cfc783c1ee625cf18772))

### [0.3.165](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.164...v0.3.165) (2026-11-25)


### ⚙️ Refactors

* **frontend:** migrate ledger and legacy statcards to Metric and MetricStrip ([504b5ab](https://github.com/Patricoaa/ERPGrafico/commit/504b5aba86c3df45a9abb70fb28aa718f3f359b6))

### [0.3.164](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.163...v0.3.164) (2026-11-25)


### 🚀 Maintenance

* **deps:** Dependabot ignora mayores de react-table, Django, pandas y numpy ([5c63ad2](https://github.com/Patricoaa/ERPGrafico/commit/5c63ad22c2374d8be2baab49d3d1f3ed5860b1ce)), closes [#311](https://github.com/Patricoaa/ERPGrafico/issues/311)

### [0.3.163](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.162...v0.3.163) (2026-11-25)


### 🚀 Maintenance

* **deps:** bump actions-rust-lang/setup-rust-toolchain from 1 to 2 ([84e9f02](https://github.com/Patricoaa/ERPGrafico/commit/84e9f02525918503758a338053d926320da950cb))
* **deps:** bump actions/setup-node from 5 to 7 ([337ebed](https://github.com/Patricoaa/ERPGrafico/commit/337ebedd6e0e01c8e89824e82345613f924d359f))

### [0.3.162](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.161...v0.3.162) (2026-11-25)


### 🚀 Maintenance

* **deps:** bump actions/checkout from 5 to 7 ([eca9470](https://github.com/Patricoaa/ERPGrafico/commit/eca9470be5bde07bbf9e223e6f852b829c9f894d))
* **deps:** bump actions/setup-python from 6 to 7 ([21515e2](https://github.com/Patricoaa/ERPGrafico/commit/21515e2b9f8324d136246e8430c20210dcae06c1))

### [0.3.161](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.160...v0.3.161) (2026-11-25)

### [0.3.160](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.159...v0.3.160) (2026-11-25)


### 🚀 Maintenance

* **deps:** bump framer-motion from 12.38.0 to 14.14.0 in /frontend ([f773eb5](https://github.com/Patricoaa/ERPGrafico/commit/f773eb585dc97f8d13dfa2c71263cb84cef381f8))
* **deps:** bump rust in /backend ([112e1fe](https://github.com/Patricoaa/ERPGrafico/commit/112e1fec6747e2d206a7a531d8f29f809e2c1ed2))

### [0.3.159](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.158...v0.3.159) (2026-11-25)


### 🚀 Maintenance

* **deps:** bump actions/upload-artifact from 6 to 7 ([2d38d8b](https://github.com/Patricoaa/ERPGrafico/commit/2d38d8b3839ba2216b24777abe70d4e328a97740))

### [0.3.158](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.157...v0.3.158) (2026-11-25)


### 📚 Documentation

* **dev-server:** CPU sin SSE4.2/AVX obliga a Next 16.1.1 en el contenedor; ignora frontend/AGENTS.md ([9b5c722](https://github.com/Patricoaa/ERPGrafico/commit/9b5c722dcf19e628c8cd6d751a1f34247165b6de))

### [0.3.157](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.156...v0.3.157) (2026-11-25)


### 🚀 Maintenance

* **core:** corrige los 9 hallazgos de Ruff en core/views.py ([c12d5be](https://github.com/Patricoaa/ERPGrafico/commit/c12d5be0ff9d28178e494d11810f01613bbd8c44))

### [0.3.156](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.155...v0.3.156) (2026-11-25)


### ✨ Features

* **hr:** liquidación como ficha documental con edición en línea ([4fa74a2](https://github.com/Patricoaa/ERPGrafico/commit/4fa74a2a74ceb324abce46ee649e7e1df6bc7c2b))
* **hr:** pagos en la liquidación contabilizada y estados de movimientos unificados ([7fed45a](https://github.com/Patricoaa/ERPGrafico/commit/7fed45acb13ae79f21ba8d60fb61232569602b87))


### 🐛 Bug Fixes

* **hr:** el perfil del empleado descuenta anticipos y pagos en su liquidación ([6839699](https://github.com/Patricoaa/ERPGrafico/commit/68396990a4d9509fab5aedb16551cb68eb7b2467))

### [0.3.155](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.154...v0.3.155) (2026-11-25)


### ✨ Features

* **frontend:** Onest y JetBrains Mono autoalojadas con next/font/local ([104a0df](https://github.com/Patricoaa/ERPGrafico/commit/104a0dfa5fb49bd5e5d05d9e1ef9c66794211d3d))

### [0.3.154](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.153...v0.3.154) (2026-11-24)

### [0.3.153](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.152...v0.3.153) (2026-11-24)


### 📚 Documentation

* ADR-0151 y plan — el bruto es la autoridad única del precio de venta ([ac82db5](https://github.com/Patricoaa/ERPGrafico/commit/ac82db5225fe8925c67c228b89ddceb905970eb3))


### ✨ Features

* **accounting:** vat.py con aritmética de IVA centralizada y fixture de paridad (ADR-0151) ([71a63b8](https://github.com/Patricoaa/ERPGrafico/commit/71a63b84f22ab51a18604b6a598e0b7973dca6a8))
* **frontend:** formularios de precio envían solo el bruto (ADR-0151) ([a0b8540](https://github.com/Patricoaa/ERPGrafico/commit/a0b8540cc1387021a30d64baabd2c37ab5095483))
* **frontend:** lib/vat.ts espejo de accounting/vat.py con test de paridad (ADR-0151) ([1acce3e](https://github.com/Patricoaa/ERPGrafico/commit/1acce3e792d7860724d73fa983d6ba98a9d73b64))
* **frontend:** tarjetas, selectores y POS muestran el bruto de la API sin convertir (ADR-0151) ([6e69e5f](https://github.com/Patricoaa/ERPGrafico/commit/6e69e5f35212027048417d8ca89684759a132410))
* **frontend:** vat.ts admite decimals opcional para netos de compra (ADR-0151) ([8ed9629](https://github.com/Patricoaa/ERPGrafico/commit/8ed9629ab01726cb9d5c4e5a4df772dfe22a9486))
* **inventory:** migración 0039 y comando audit_sale_prices re-derivan netos desde el bruto (ADR-0151) ([9a80000](https://github.com/Patricoaa/ERPGrafico/commit/9a8000036384222025d43f6442cf9fc98232deaa))
* **inventory:** PricingRule y ProductUoMPrice derivan el neto solo del bruto (ADR-0151) ([36eb222](https://github.com/Patricoaa/ERPGrafico/commit/36eb2222de575a3e5aa10bdbbdf2704cfe5773c9))
* **inventory:** Product deriva el neto solo del bruto y agrega price_surcharge_gross (ADR-0151) ([ff6bb7b](https://github.com/Patricoaa/ERPGrafico/commit/ff6bb7b4e6147c914ba721cbde47d414b8e1ab90))
* **inventory:** serializers exponen el bruto como autoridad (price_surcharge_gross, min_variant_price_gross) (ADR-0151) ([5a5b9d6](https://github.com/Patricoaa/ERPGrafico/commit/5a5b9d6fd24d08377dc53c3931da1b3f019a542e))


### ⚙️ Refactors

* **frontend:** compras, producción y checkout usan vat.ts; edición masiva de variantes envía solo bruto (ADR-0151) ([ff71957](https://github.com/Patricoaa/ERPGrafico/commit/ff719572c1d12e0fcfdba0a232b470806e776e38))
* **frontend:** IVA obligatorio en PricingUtils y totales del POS, sin 0.19/1.19 por defecto (ADR-0151) ([db26cdc](https://github.com/Patricoaa/ERPGrafico/commit/db26cdc4d23e9524b0f9271d6b7905c9f8d6666b))
* **inventory:** migración 0039 autocontenida con test de paridad, tasa de IVA resuelta una vez por lista, docs ADR-0151 y mock de useVatRate corregidos ([8b23441](https://github.com/Patricoaa/ERPGrafico/commit/8b234418edfd8462e565d4d0119e2308bd36fae7))
* **inventory:** PricingService y servicios de venta usan vat.py y variant_sale_price (ADR-0151) ([9a5c7a3](https://github.com/Patricoaa/ERPGrafico/commit/9a5c7a368564cf8ce1b9469715e8d47fea29d3a7))


### 🐛 Bug Fixes

* **inventory:** 0039 depende también de 0038_manufacturable_not_purchasable (una sola hoja) ([362c477](https://github.com/Patricoaa/ERPGrafico/commit/362c47746a40ffca5ea73fdc475ca3e0b7f932db))
* **inventory:** bruto None explícito limpia también el neto; grossOf a nivel de módulo (ADR-0151) ([6fea252](https://github.com/Patricoaa/ERPGrafico/commit/6fea2529a86f259380f23e624309f0dc28153253))
* **inventory:** el bloque de precios usa lib/vat.ts y la tasa configurada (guardia ADR-0151) ([6c73767](https://github.com/Patricoaa/ERPGrafico/commit/6c73767ba2691371dc09758b908dffc1ca4438c3)), closes [#275](https://github.com/Patricoaa/ERPGrafico/issues/275)
* **inventory:** el listado de productos expone sale_price_gross; ADR-0151 aceptado y test end-to-end ([e634231](https://github.com/Patricoaa/ERPGrafico/commit/e6342311a537f9c6617ee660a065dafe8445aa56))
* **inventory:** el listado expone modo de herencia, recargo y precio resuelto; el selector de variantes muestra el bruto cobrado (ADR-0151) ([cf68023](https://github.com/Patricoaa/ERPGrafico/commit/cf680237d48fba8f95081d68bda465ad6df7108b))
* **inventory:** imports (ratchet Ruff) y helper de historial de precios escribe el bruto (ADR-0151) ([44065f4](https://github.com/Patricoaa/ERPGrafico/commit/44065f4b3a5ba9c0a83308098d24cdb6a68136d2))
* **inventory:** limpiar el recargo por servicio también limpia el bruto (ADR-0151) ([dd2cec2](https://github.com/Patricoaa/ERPGrafico/commit/dd2cec2ba758249aa5567d3da4a60d05ec61c84d))
* **inventory:** un bruto 0 explícito sin neto deja 0/0 en vez de re-derivar el neto viejo (ADR-0151) ([6856015](https://github.com/Patricoaa/ERPGrafico/commit/6856015a9d492006d57b2ed93903d497f213e856))
* **inventory:** VariantSelectorModal usa precio resuelto y omite PricingUtils ([718a07d](https://github.com/Patricoaa/ERPGrafico/commit/718a07db5af29c414ccfd4de50ac807c21b3fe8a))


### 🧪 Testing

* **accounting:** guardia ci_gate contra aritmética de IVA fuera de vat.py y vat.ts (ADR-0151) ([7984c60](https://github.com/Patricoaa/ERPGrafico/commit/7984c60d78086d72c9b643d6ba04ec2df0aacf8f))
* **inventory:** el conteo de lecturas en save() excluye el vector del índice de búsqueda ([9ff718e](https://github.com/Patricoaa/ERPGrafico/commit/9ff718e3cce046c1ab1a465635c1242c3c416bba))

### [0.3.152](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.151...v0.3.152) (2026-11-24)

### [0.3.151](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.150...v0.3.151) (2026-11-24)


### 🧪 Testing

* **documents:** hr.payroll pertenece al dominio hr ([3da125e](https://github.com/Patricoaa/ERPGrafico/commit/3da125e4f3ae307e39dfa3242f6c1f2a619e6d84))


### 📚 Documentation

* ADR-0155 dominio RRHH y ventana reciente en relaciones documentales ([cf62a28](https://github.com/Patricoaa/ERPGrafico/commit/cf62a2803e8ddca01ded977fa06508d9db4bcf48))
* ADR-0156 movimientos con el empleado ([dd54e17](https://github.com/Patricoaa/ERPGrafico/commit/dd54e17a64bb3eedbc0e8b565a2a7955d3b154de))
* diseño de movimientos con el empleado (pago, anticipo, préstamo) ([234a248](https://github.com/Patricoaa/ERPGrafico/commit/234a2487220a38e2001b5cdb6b55b94e8adc76e5))
* **hr:** amplía diseño y plan a todos los drawers de entidades de RRHH ([ad45410](https://github.com/Patricoaa/ERPGrafico/commit/ad4541040c3ea4da1b8bc60d219fab0ed42cb39f))
* **hr:** corrige referencias del plan ([3d71a09](https://github.com/Patricoaa/ERPGrafico/commit/3d71a09fcd0aeda2f62dafeadc6ab23fb76b9db8))
* **hr:** diseño de la pestaña Relaciones de empleado, dominio RRHH y ventana reciente ([581092c](https://github.com/Patricoaa/ERPGrafico/commit/581092cc8102ff55dbb52e6987ccd72862102093))
* **hr:** plan de implementación de la pestaña Relaciones de empleado ([4b2833e](https://github.com/Patricoaa/ERPGrafico/commit/4b2833e96ca7220ca454d22cdcd0781196ea6b72))
* plan de implementación de movimientos con el empleado ([4ae9cc5](https://github.com/Patricoaa/ERPGrafico/commit/4ae9cc5c6c5e0c5660626804f461f9e678de1021))


### ⚙️ Refactors

* **hr:** conceptos de nómina con drawer registrado, política de vistas y buscador ([a787fe8](https://github.com/Patricoaa/ERPGrafico/commit/a787fe8a5578ec5f1371ee1cfaa20ec7cd4665cb))


### 🐛 Bug Fixes

* **documents:** botones de la pestaña de relaciones no envían el formulario, badges con total, precarga en RRHH ([43163d9](https://github.com/Patricoaa/ERPGrafico/commit/43163d9840c0969bee69471ff9abed2ab5ba7d34))
* **hr:** hallazgos de la revisión final de movimientos con empleado ([f6f20d0](https://github.com/Patricoaa/ERPGrafico/commit/f6f20d01cc7b167ccbab11fba8ff9b8a7860b51e))
* **hr:** layout de conceptos como el resto de client views ([0e5efd2](https://github.com/Patricoaa/ERPGrafico/commit/0e5efd2343afee14fdae8311ccb592ccf6ff7deb))
* **hr:** minors diferidos de movimientos con empleado ([54b1469](https://github.com/Patricoaa/ERPGrafico/commit/54b1469f41d7c459fcf38275f53dcae2b22db905))
* **hr:** normalizar respuesta plana de movimientos en useEmployeeMovementHistory ([bd0a593](https://github.com/Patricoaa/ERPGrafico/commit/bd0a5935a880d9b7f179fc428c7922549a03fe76))
* **hr:** pendientes diferidos de movimientos con empleado ([d610bff](https://github.com/Patricoaa/ERPGrafico/commit/d610bff60e3aec49d03d56af83f73816c8a158c2))


### 💅 Styling

* **backend:** ordena imports, quita imports sin uso y renombra variables ambiguas (ratchet Ruff) ([ce027a4](https://github.com/Patricoaa/ERPGrafico/commit/ce027a4e195713283ac7e017d21be022c45ce502))


### ✨ Features

* **accounting:** la línea del asiento usa «Concepto» y el drawer deja el ciclo de vida ([3592355](https://github.com/Patricoaa/ERPGrafico/commit/35923557b2c7065037233f842f477723a7db21db))
* **documents:** dominio RRHH y filtro window en el esquema y la API de relaciones ([cf771aa](https://github.com/Patricoaa/ERPGrafico/commit/cf771aa7d09cd9afb75792d91c74b9428876c487))
* **documents:** la pestaña de relaciones pide la ventana reciente y ofrece «Ver más» ([a03dda0](https://github.com/Patricoaa/ERPGrafico/commit/a03dda03d5cdf6478e5a7096e20dfbc01e898463))
* **documents:** ventana reciente (window=recent) con conteo de ocultos por área ([899ca28](https://github.com/Patricoaa/ERPGrafico/commit/899ca2898da4e10ece6e64bffaf2d7500b0ea1d5))
* **hr:** API de movimientos, permisos y registros ([5bf944b](https://github.com/Patricoaa/ERPGrafico/commit/5bf944b8f97c7a92027c0b2214783257fcb0f943))
* **hr:** asignaciones en liquidación y cuentas de préstamos en ajustes ([3ab4a6b](https://github.com/Patricoaa/ERPGrafico/commit/3ab4a6b97156a8ba4d67d5e0732bb15346d093e1))
* **hr:** cálculo de préstamo (cuota fija, recálculo del resto) ([9b33092](https://github.com/Patricoaa/ERPGrafico/commit/9b330927e7d78bf8899354b7547c2f83c5e1dc07))
* **hr:** contabilización y saldos de liquidación desde asignaciones ([adf578c](https://github.com/Patricoaa/ERPGrafico/commit/adf578c7deba1e74c995d9e13f1154ebece1c1e9))
* **hr:** cuentas de préstamos/intereses y tope legal en ajustes ([1975551](https://github.com/Patricoaa/ERPGrafico/commit/19755519e24c9885cd203c9743f241f3eb6faf8e))
* **hr:** dominio hr y proveedores de relaciones de empleado, liquidación, anticipo, inasistencia y pago ([676c615](https://github.com/Patricoaa/ERPGrafico/commit/676c615d7478e7f46fbec605f6afe94d95d7b24f))
* **hr:** Employee pasa al patrón Archivo (is_active) con fecha de egreso ([73ee441](https://github.com/Patricoaa/ERPGrafico/commit/73ee441ba4ccd0e51562863cfa665fcc1963a854))
* **hr:** historial de movimientos en la ficha del empleado ([59c05df](https://github.com/Patricoaa/ERPGrafico/commit/59c05dfa3a7dde3fa2361380f0d1efbd0a4c0c83))
* **hr:** lista y drawer de movimientos con empleado ([b2e30a3](https://github.com/Patricoaa/ERPGrafico/commit/b2e30a3c517d23aeeaa8fa9c0c919bb0788ae2f6))
* **hr:** migración de anticipos y pagos de sueldo a movimientos ([d070136](https://github.com/Patricoaa/ERPGrafico/commit/d070136a8b20648d84b80f286cdfc3e4bff2fa5c))
* **hr:** modelos de movimientos, asignaciones y cuotas ([460b212](https://github.com/Patricoaa/ERPGrafico/commit/460b2126056e0b7c63d8d03300acc014c6f98926))
* **hr:** pestaña Relaciones en la ficha de empleado ([b1623e6](https://github.com/Patricoaa/ERPGrafico/commit/b1623e68247347f0497954f075092e81074df168))
* **hr:** pestaña Relaciones en los drawers de inasistencia y anticipo ([ef5efcb](https://github.com/Patricoaa/ERPGrafico/commit/ef5efcb023afec867cb7daac5264b2b0bfe0a6a7))
* **hr:** retira SalaryAdvance y registra relaciones de movimientos ([6fc2679](https://github.com/Patricoaa/ERPGrafico/commit/6fc26798baf7b908bbaad18c268a04a622186571))
* **hr:** servicio de movimientos, asignaciones y saldo de liquidación único ([2b1b0e6](https://github.com/Patricoaa/ERPGrafico/commit/2b1b0e6a917ce3297a9d21239f34ce26093aa385))
* **hr:** tipos, API y hooks de movimientos ([ab1f57f](https://github.com/Patricoaa/ERPGrafico/commit/ab1f57f4ef3d9f28ab1c74687dcb6e39e9cefc54))


### 🚀 Maintenance

* **agents:** registra la skill ci-cd-and-automation en skills-lock.json ([c78a374](https://github.com/Patricoaa/ERPGrafico/commit/c78a374d1319d867dd0efc68d939a3cda7c684fe))

### [0.3.150](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.149...v0.3.150) (2026-11-24)


### 🐛 Bug Fixes

* **backend:** suite completa en verde en Postgres y bloqueante en CI ([168289d](https://github.com/Patricoaa/ERPGrafico/commit/168289daa2108d56f3f9beb628ac42ce7cbcf832))
* **core:** señales del índice de búsqueda con referencia fuerte; test WS con acceso a BD ([92ab407](https://github.com/Patricoaa/ERPGrafico/commit/92ab407a997375d2483009952deccfbea7a5f0ba))

### [0.3.149](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.148...v0.3.149) (2026-11-24)

### [0.3.148](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.147...v0.3.148) (2026-11-24)


### 🧪 Testing

* **ci:** el censo no-unsafe corre solo sus reglas y el job de tests tiene 4 GB de heap ([95598b3](https://github.com/Patricoaa/ERPGrafico/commit/95598b3501fe968989e1cf509b26a39455318241)), closes [#283](https://github.com/Patricoaa/ERPGrafico/issues/283)
* **frontend:** alinea 6 tests rojos de master con decisiones de producto vigentes ([1dd4755](https://github.com/Patricoaa/ERPGrafico/commit/1dd4755e7a9e396ec68672354773baa47a6b3729))


### 🐛 Bug Fixes

* **frontend:** "use client" en los 24 hooks de cliente que no lo declaraban ([7d854aa](https://github.com/Patricoaa/ERPGrafico/commit/7d854aa4e7c4b8c0ecd0f75e7ae30d2fb5d3d722))
* **inventory:** selectores de análisis usan timezone.localdate() en vez de date.today() ([13166b5](https://github.com/Patricoaa/ERPGrafico/commit/13166b5fc7877a04beec7e3fbed32c54b3769ec8))

### [0.3.147](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.146...v0.3.147) (2026-11-24)


### 📚 Documentation

* **design:** consolida el design system y alinea contratos y código (ADR-0157) ([f8bd9ee](https://github.com/Patricoaa/ERPGrafico/commit/f8bd9eec215030c13c66922d6908ae583126be8a))

### [0.3.146](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.145...v0.3.146) (2026-11-23)


### 🐛 Bug Fixes

* **pos:** asistente de NC/ND apilado en el drawer padre en lugar de pestaña global ([88fd39c](https://github.com/Patricoaa/ERPGrafico/commit/88fd39c8196d9252532647294088019c968c1ff6))
* **pos:** ítems del carrito desplegados en el checkout y botón Atrás del mismo tamaño que Siguiente ([f8500f8](https://github.com/Patricoaa/ERPGrafico/commit/f8500f8527630d544cf4403cc095f4f065060ad2))
* **sales:** ocultar Registrar DTE en boletas auto-emitidas y limpiar código muerto del panel DTE ([916c37e](https://github.com/Patricoaa/ERPGrafico/commit/916c37e4d28a469315f9b30065908a31e9d2efdb))

### [0.3.145](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.144...v0.3.145) (2026-11-23)


### ⚙️ Refactors

* **sales:** quitar notes de la orden de venta ([fbda0a9](https://github.com/Patricoaa/ERPGrafico/commit/fbda0a9069015aa183d132725e11b9cf8a1ef5b9))


### ✨ Features

* **contacts:** alinear el layout del drawer de contacto y agregar pestaña Relaciones ([82ed97c](https://github.com/Patricoaa/ERPGrafico/commit/82ed97c7dc7136f0ae54bdbba9939422dc5b5a91))
* **orders:** totales al pie de la ficha documental y sin campo Notas ([da607bc](https://github.com/Patricoaa/ERPGrafico/commit/da607bcbcecb101dd774fffc67dfaf0c6a5767fa))
* **pos:** drilldown en línea de entidades enlazadas dentro del drawer de ventas (ADR-0153) ([53af862](https://github.com/Patricoaa/ERPGrafico/commit/53af8629e2f21e44dd790633464476984feb9176))
* **pos:** modal de variantes en lista compacta y bloqueo de productos sin existencias ([7298331](https://github.com/Patricoaa/ERPGrafico/commit/7298331335102bc94ab7726c0d4e1e65d0af39cc))
* **pos:** panel derecho de resumen táctil, salvapantallas por inactividad y encabezados de paso ([#277](https://github.com/Patricoaa/ERPGrafico/issues/277)) ([a1888ab](https://github.com/Patricoaa/ERPGrafico/commit/a1888abcc46d7cb85e1f6c8117617067111b0946))


### 🚀 Maintenance

* columna de fecha con hora de creación en listas de OV/OC e IP del servidor de desarrollo ([eb2cf8a](https://github.com/Patricoaa/ERPGrafico/commit/eb2cf8a606affd3ca0325750d465cdf5bfb9a458))

### [0.3.144](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.143...v0.3.144) (2026-11-22)


### ⚙️ Refactors

* **workspace:** useEntityPanelRoute pasa a useCreatePanelRoute y se congela la lectura manual de ?selected (ADR-0152) ([f3bf01c](https://github.com/Patricoaa/ERPGrafico/commit/f3bf01c478acee8548e4c62fa047abd341391712))

### [0.3.143](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.142...v0.3.143) (2026-11-22)


### ✨ Features

* **accounting:** cuenta, asiento (vista) y documentos/importaciones RCV abren pestañas propias (ADR-0152, oleada 2) ([8e6a1a2](https://github.com/Patricoaa/ERPGrafico/commit/8e6a1a256041868590591cda9653c48ce4a86d85))
* **contacts:** cada contacto abre su propia pestaña (ADR-0152, oleada 1) ([614c4d2](https://github.com/Patricoaa/ERPGrafico/commit/614c4d2c4d365e8e7ba9afc9f9bf1e3c65ab24c5))
* **documents:** las listas de documentos abren una pestaña por documento y resaltan la fila activa (ADR-0152, oleada 5) ([9fd57f8](https://github.com/Patricoaa/ERPGrafico/commit/9fd57f83f23f54d7be5177f3666e5a2c7fe7043b))
* **hr,settings:** empleado, ausencia, anticipo, nómina y usuario abren pestañas propias (ADR-0152, oleada 2) ([6ab364c](https://github.com/Patricoaa/ERPGrafico/commit/6ab364cbf934f496a13d647766977e060c2ce6c1))
* **inventory:** categoría de UdM y conteo abren pestañas propias (ADR-0152, oleada 3) ([74bb646](https://github.com/Patricoaa/ERPGrafico/commit/74bb6465179306f215707a12a0c36783b4e3c7f0))
* **inventory:** producto, categoría, almacén, UdM, atributo y regla abren pestañas propias (ADR-0152, oleada 2) ([7f0738a](https://github.com/Patricoaa/ERPGrafico/commit/7f0738a90c11c88f29b8500099aa033fd4485d50))
* **partners,inventory,sales:** socios, distribuciones, movimientos y terminales POS abren pestañas propias; contratos al día (ADR-0152, oleada 4) ([2f964fc](https://github.com/Patricoaa/ERPGrafico/commit/2f964fcc018ef3d95d98138e2c75c208f6ee60bb))
* **production,finance:** lista de materiales y presupuesto abren pestañas propias (ADR-0152, oleada 3) ([ec6d1d0](https://github.com/Patricoaa/ERPGrafico/commit/ec6d1d03edfe93a0f510d29b8e1350a137d5b346))
* **production:** las órdenes de trabajo abren una pestaña por OT con su display_id (ADR-0152) ([5f9814f](https://github.com/Patricoaa/ERPGrafico/commit/5f9814f80aa0b387503e7c21da9090035a87a6da))
* **tabs:** ADR-0152 y oleada 0 de pestañas de registro múltiples ([#260](https://github.com/Patricoaa/ERPGrafico/issues/260)) ([663706e](https://github.com/Patricoaa/ERPGrafico/commit/663706e344bf10099f394e9121ef84197963831e))
* **treasury,tax,purchasing:** banco, método de pago, crédito, F29 y suscripción abren pestañas propias (ADR-0152, oleada 3) ([3dc6c12](https://github.com/Patricoaa/ERPGrafico/commit/3dc6c12f6dc981e4b5c8fd688e93d3c9b2a4dcd6))
* **treasury:** cuentas, movimientos, ventas/sincronizaciones y hardware de cobro abren pestañas propias (ADR-0152, oleada 3) ([70a7382](https://github.com/Patricoaa/ERPGrafico/commit/70a73825423e025421930d527bc9397c324dce76))
* **workspace:** OT y asientos pasan a features/, detalle de estado de tarjeta como pestaña y retiro de código muerto (ADR-0152, oleada 5) ([b4b7409](https://github.com/Patricoaa/ERPGrafico/commit/b4b7409df67a98c8b24cfe2568355227c9cb3ddc))

### [0.3.142](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.141...v0.3.142) (2026-11-22)


### 🐛 Bug Fixes

* **production:** el wizard de OT avanza tras activar la OT; quita ?step= de la URL ([e48e046](https://github.com/Patricoaa/ERPGrafico/commit/e48e0468eea4549c71e9d262c1d4c75eaab14bcc))

### [0.3.141](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.140...v0.3.141) (2026-11-22)


### ✨ Features

* **inventory-analytics:** rediseño tab Inventario, cobertura movida desde Abastecimiento ([bae2df9](https://github.com/Patricoaa/ERPGrafico/commit/bae2df90b0ed2655677b7b1aa0d0bc182e5d480a))

### [0.3.140](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.139...v0.3.140) (2026-11-22)


### ✨ Features

* **costs:** rediseño tab Costos y layout común de gráficos (ChartSection) ([74907f8](https://github.com/Patricoaa/ERPGrafico/commit/74907f80baa8c7e5690b61045db8d9296028b957))

### [0.3.139](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.138...v0.3.139) (2026-11-21)


### ⚙️ Refactors

* **dry:** unificar cancelacion de ordenes, notas de credito/debito y guards de periodo ([3a8a74e](https://github.com/Patricoaa/ERPGrafico/commit/3a8a74e768f45293897a018311e658064acbdcd9))

### [0.3.138](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.137...v0.3.138) (2026-11-21)


### ✨ Features

* **pricing:** merge tab Precio — dual-axis chart, precios c/IVA, Margen en Sales, remover efectos históricos ([07c2bca](https://github.com/Patricoaa/ERPGrafico/commit/07c2bca91e4f8d4f24e50a37937d23d73d5118c7))
* **pricing:** rediseño tab Precio — dual-axis chart, precios c/IVA, remover efectos históricos y costo unitario ([5eb5c7b](https://github.com/Patricoaa/ERPGrafico/commit/5eb5c7b4d6f4a1da8e184705e7b3e71b3cffde35))

### [0.3.137](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.136...v0.3.137) (2026-11-21)


### ✨ Features

* **inventory:** análisis de producto con 8 tabs por decisión ([bc68311](https://github.com/Patricoaa/ERPGrafico/commit/bc683110e1a7c02edc0dd1ef54a3da98153ba206))
* **inventory:** cambios de precio de lista y serie por regla en pricing ([484defd](https://github.com/Patricoaa/ERPGrafico/commit/484defd343d136c16b9ff8c3f54a171ff0cecae3))
* **inventory:** composición del resumen del análisis de producto ([6644405](https://github.com/Patricoaa/ERPGrafico/commit/664440574a1d504c7d235ce7179769098aede5c6))
* **inventory:** composición y evolución teórica de la BOM en costs ([2dbb17e](https://github.com/Patricoaa/ERPGrafico/commit/2dbb17e3887acb69e71a937a66462f9366487168))
* **inventory:** composición y hallazgos del tab abastecimiento ([ced842c](https://github.com/Patricoaa/ERPGrafico/commit/ced842c5ab40ecfe45eb52cc4df4d5313d1ff453))
* **inventory:** composición y hallazgos del tab costos ([3fcb000](https://github.com/Patricoaa/ERPGrafico/commit/3fcb00030dbfc59b1aa6bfff6d58abb33b14d047))
* **inventory:** composición y hallazgos del tab inventario ([0bb01e8](https://github.com/Patricoaa/ERPGrafico/commit/0bb01e813efe5860e46e19fab27b608c4c387524))
* **inventory:** composición y hallazgos del tab precio y margen ([8a20a77](https://github.com/Patricoaa/ERPGrafico/commit/8a20a7708cd4a3efe87ddeea8a7c2a6c1d9f6e55))
* **inventory:** composición y hallazgos del tab producción ([4805ac4](https://github.com/Patricoaa/ERPGrafico/commit/4805ac4bb0493febb6f07dd91680c0daa5dd593e))
* **inventory:** composición y hallazgos del tab suscripción ([560a788](https://github.com/Patricoaa/ERPGrafico/commit/560a7887ca02b475a817db7b9123bc096381abcc))
* **inventory:** composición y hallazgos del tab ventas ([37841e3](https://github.com/Patricoaa/ERPGrafico/commit/37841e35ee34e01cde8c6e1f1a5ae86b42806a34))
* **inventory:** control de período para el análisis de producto ([446e84e](https://github.com/Patricoaa/ERPGrafico/commit/446e84e9d2a5aa2516c3bf50cfbf271fe0eb8d35))
* **inventory:** costo real por orden en costs ([3a88638](https://github.com/Patricoaa/ERPGrafico/commit/3a8863843b431acebdd872042520998eb3ef50bc))
* **inventory:** efectos antes vs después de cambios de precio y reglas ([9e56fb8](https://github.com/Patricoaa/ERPGrafico/commit/9e56fb87c2e8ce54b938a7665f0cf3aef108feae))
* **inventory:** endpoint costs con modo, costo ponderado y compras ([719d26b](https://github.com/Patricoaa/ERPGrafico/commit/719d26bdf9da5757ec305a75a6746c9463e04f23))
* **inventory:** endpoint pricing con KPIs y serie de precio y margen ([942e4a8](https://github.com/Patricoaa/ERPGrafico/commit/942e4a8348421f37aeac7d2a174c1ac1141e589e))
* **inventory:** endpoint procurement con cobertura, compras y período anterior ([8cab7a4](https://github.com/Patricoaa/ERPGrafico/commit/8cab7a4e5e98d2e01eefd94d15f5d14a0c44ae45))
* **inventory:** endpoint production-analysis con el rol fabricado ([2b6a548](https://github.com/Patricoaa/ERPGrafico/commit/2b6a548473ee1fb7435737cbb8a8dfde52cd9912))
* **inventory:** endpoint sales con unidades, clientes y serie con período anterior ([8673a27](https://github.com/Patricoaa/ERPGrafico/commit/8673a27eb4caaeff9ffb76f2903995c9532f1306))
* **inventory:** endpoint stock-analysis con existencia, comprometido y rotación ([36c3961](https://github.com/Patricoaa/ERPGrafico/commit/36c3961b1950c7d6ebbd2711bdd791ffcf22d940))
* **inventory:** endpoint subscription-analysis con costo recurrente y pagos ([8f7a109](https://github.com/Patricoaa/ERPGrafico/commit/8f7a109b4a874a524c3cdf5cef664e417fdbcd93))
* **inventory:** endpoint y hook de capacidades de producto ([a5220c0](https://github.com/Patricoaa/ERPGrafico/commit/a5220c07d439a82d0fa710656ff87918adbd3a9b))
* **inventory:** granularidad automática según el período ([e0ac834](https://github.com/Patricoaa/ERPGrafico/commit/e0ac8341aa2a6be3b292ff0d03dab78eda1aa803))
* **inventory:** granularidad semanal en sales-impact ([6db8451](https://github.com/Patricoaa/ERPGrafico/commit/6db84511b4dbeac8318797266d8c34583da0013e))
* **inventory:** hook useProductCosts y contrato del endpoint costs ([e0be2a9](https://github.com/Patricoaa/ERPGrafico/commit/e0be2a9c696c3341e9511651bc7ea5ce91510bf2))
* **inventory:** hook useProductPricing y contrato del endpoint pricing ([3f677bc](https://github.com/Patricoaa/ERPGrafico/commit/3f677bc4b5ff0ced137d1813d59885359c3694e8))
* **inventory:** hook useProductProcurement y contrato del endpoint procurement ([83db8e6](https://github.com/Patricoaa/ERPGrafico/commit/83db8e60f85801412e53bc09ca4a011b694a09b4))
* **inventory:** hook useProductProductionAnalysis y contrato del endpoint production-analysis ([2dbef8a](https://github.com/Patricoaa/ERPGrafico/commit/2dbef8a055ff7abc3807bd7263b3878e84ee4240))
* **inventory:** hook useProductSales y contrato del endpoint sales ([32df10e](https://github.com/Patricoaa/ERPGrafico/commit/32df10e84c92fe522b947f46c1e47cc5a9090c57))
* **inventory:** hook useProductStockAnalysis y contrato del endpoint stock-analysis ([4f772a6](https://github.com/Patricoaa/ERPGrafico/commit/4f772a698501da93be9fab66b461a58881ab48aa))
* **inventory:** hook useProductSubscriptionAnalysis y contrato del endpoint subscription-analysis ([5530d7c](https://github.com/Patricoaa/ERPGrafico/commit/5530d7ce7d8450997fb84d8ae05cb4e232ee7f8d))
* **inventory:** marco de bloque de análisis con skeleton ([e23f23d](https://github.com/Patricoaa/ERPGrafico/commit/e23f23da51f64db36c7cd90b2e599e814e26886f))
* **inventory:** modelo de período del análisis de producto ([87062e7](https://github.com/Patricoaa/ERPGrafico/commit/87062e7341daeaa997f58dc8547db5a5155c9647))
* **inventory:** período en el riel y segmento interno en el análisis de producto ([ed8a11d](https://github.com/Patricoaa/ERPGrafico/commit/ed8a11d760fe5eea69917542b514fc2c22e4d95d))
* **inventory:** proveedores y pendiente de recibir en procurement ([e3ca195](https://github.com/Patricoaa/ERPGrafico/commit/e3ca195cd4758a77d3bf45b747361b07a7a6a03a))
* **inventory:** repartos por cliente, canal, variante y unidad en sales ([e8b87c1](https://github.com/Patricoaa/ERPGrafico/commit/e8b87c1d8ee1940fe3355fcd1250d8c8249eb3e1))
* **inventory:** resumen con cifras y hallazgos de todos los tabs ([f07bfe0](https://github.com/Patricoaa/ERPGrafico/commit/f07bfe08ee1902e514f01259964c68ef36f99e67))
* **inventory:** rol insumo en production-analysis ([6f1b39d](https://github.com/Patricoaa/ERPGrafico/commit/6f1b39dc5d698cf8b1dceb64806f9d274ef9f210))
* **inventory:** serie, flujos y ajustes en stock-analysis ([8f9530a](https://github.com/Patricoaa/ERPGrafico/commit/8f9530ade4a3a846d37ed834a1f241d69357953a))
* **inventory:** stock por bodega y por variante en stock-analysis ([656c5fe](https://github.com/Patricoaa/ERPGrafico/commit/656c5fe01e596ff6987c0063ce99d969ccef06d7))
* **inventory:** tab abastecimiento con cobertura, proveedores y pendientes ([228c02f](https://github.com/Patricoaa/ERPGrafico/commit/228c02fee077f7c0261c6ff190eaa58cdcf8c1bc))
* **inventory:** tab costos por modo de costo ([8308ba6](https://github.com/Patricoaa/ERPGrafico/commit/8308ba6d41b3a4e7fb2fff3dc61d6031bcf34a16))
* **inventory:** tab inventario con existencia, rotación, flujos y bodegas ([0d59b54](https://github.com/Patricoaa/ERPGrafico/commit/0d59b545a781d2a85628798ec0bfec7fd6e14228))
* **inventory:** tab precio y margen con impacto del precio en las ventas ([e81b181](https://github.com/Patricoaa/ERPGrafico/commit/e81b181706c6d38cd606ca5f807a1eb3605def06))
* **inventory:** tab producción por rol fabricado e insumo ([f25544b](https://github.com/Patricoaa/ERPGrafico/commit/f25544b1df89225379aa4fae2dd0e2c51fb305d1))
* **inventory:** tab suscripción con costo recurrente, pagos y vencimientos ([56db0a0](https://github.com/Patricoaa/ERPGrafico/commit/56db0a0c5a85c4756f69ee17d329501ca07bd5c6))
* **inventory:** tab ventas de volumen, clientes y canales ([728dad2](https://github.com/Patricoaa/ERPGrafico/commit/728dad21cd9c797fd6e438f1b3d6b6f31040e0d4))
* **inventory:** visibilidad condicional en tab de logística según switches de compra/venta y stock ([65f294c](https://github.com/Patricoaa/ERPGrafico/commit/65f294cfd9f0747526e4599bad297e5079147702))
* **inventory:** zona Vista del riel para controles contextuales ([255ce90](https://github.com/Patricoaa/ERPGrafico/commit/255ce90b3cabf5601d73a946146607e5998ad49a))


### ⚙️ Refactors

* **inventory:** aísla los tabs de insights legado en LegacyInsightsPanel ([555d375](https://github.com/Patricoaa/ERPGrafico/commit/555d37599328c1c9db263cbf7ae58e5e6096ed55))
* **inventory:** bloques de análisis reciben período y usan SkeletonShell ([20142b6](https://github.com/Patricoaa/ERPGrafico/commit/20142b61a1478f28cbf5c90b2817c13bb17d8f44))
* **inventory:** controles de bloques en la zona Vista y granularidad automática ([565d295](https://github.com/Patricoaa/ERPGrafico/commit/565d2955e44a9395a499d587bad0550efb6896f3))
* **inventory:** registro de tabs de análisis con 8 tabs por decisión ([45e4b74](https://github.com/Patricoaa/ERPGrafico/commit/45e4b746db665e5360e5486ba95f2d3b3279c1e1))
* **inventory:** retira el panel y los bloques legado del análisis de producto ([9c0bfaa](https://github.com/Patricoaa/ERPGrafico/commit/9c0bfaa17c3249db8a2af337e30b301d0d389a5d))
* **inventory:** retira los endpoints legado del análisis de producto ([2d50321](https://github.com/Patricoaa/ERPGrafico/commit/2d50321a33948c0c81430397d8fee8c24ff1dfad))


### 📚 Documentation

* **adr:** 0150 actualizado con los 8 tabs y la zona Vista ([dcbbcbd](https://github.com/Patricoaa/ERPGrafico/commit/dcbbcbd8ee5b734bc17c847b9afb614e3eb1747a))
* **adr:** 0150 análisis de producto por bloque y período ([291d147](https://github.com/Patricoaa/ERPGrafico/commit/291d1477917869029802432e31e9d844107bf714))
* el acceso a documentos desde el análisis de producto no se repone ([1d4f072](https://github.com/Patricoaa/ERPGrafico/commit/1d4f0727a8268cc0453da9d1567f6d133a91298b))
* **inventory:** diseño y plan del rediseño del análisis de producto ([315b9a6](https://github.com/Patricoaa/ERPGrafico/commit/315b9a6b8b2c6477a208ef4c4c90d09a1d4f1ce9))
* **inventory:** diseño y plan del tab abastecimiento ([6180651](https://github.com/Patricoaa/ERPGrafico/commit/618065162d76e215beaf9af633abab12629189a8))
* **inventory:** diseño y plan del tab costos ([b9be86d](https://github.com/Patricoaa/ERPGrafico/commit/b9be86d58f819e2ceec5a242b76826ec09cb04b8))
* **inventory:** diseño y plan del tab inventario ([66c2a41](https://github.com/Patricoaa/ERPGrafico/commit/66c2a4101144be91fef0144667f0a2f052805650))
* **inventory:** diseño y plan del tab precio y margen ([fbc4043](https://github.com/Patricoaa/ERPGrafico/commit/fbc4043945f77926f9fb2c86781792598d130710))
* **inventory:** diseño y plan del tab producción ([63b2259](https://github.com/Patricoaa/ERPGrafico/commit/63b225948011f24a946a6a38c55935a15555088e))
* **inventory:** diseño y plan del tab resumen ([3a77147](https://github.com/Patricoaa/ERPGrafico/commit/3a77147c7ac10dd3972db533ad2d5ccb7f2bf7c0))
* **inventory:** diseño y plan del tab suscripción ([e9f246d](https://github.com/Patricoaa/ERPGrafico/commit/e9f246de35198b11f54fa5ed41d12c09707d05f5))
* **inventory:** diseño y plan del tab ventas ([fe34c19](https://github.com/Patricoaa/ERPGrafico/commit/fe34c19a677683e68ec0bcf97ce69655eec2e0ff))
* **inventory:** plan de retiro del legado del análisis de producto ([48c0a5f](https://github.com/Patricoaa/ERPGrafico/commit/48c0a5fb771de46ef785fe5808fa5a62cac955e0))
* **inventory:** planificación de tabs y plan de infraestructura del análisis de producto ([b0f0838](https://github.com/Patricoaa/ERPGrafico/commit/b0f0838e502e079ae9315a0e1f42716154167c2e))
* resumen en ADR-0150 ([dd3f376](https://github.com/Patricoaa/ERPGrafico/commit/dd3f3762d5ab730322fd302706c0c5335c2e1271))
* retiro del legado del análisis de producto ([b8c3141](https://github.com/Patricoaa/ERPGrafico/commit/b8c3141584d79253a2f7a101c6a637eccc39a861))
* tab abastecimiento en ADR-0150 y contratos ([811a4cd](https://github.com/Patricoaa/ERPGrafico/commit/811a4cd10ad78653bce63368597d69434402907c))
* tab costos y regla fabricable no comprable en ADR-0150 y contratos ([f7f353d](https://github.com/Patricoaa/ERPGrafico/commit/f7f353d0386eca43104cfc43640ec3294a375348))
* tab inventario en ADR-0150 y contratos ([b50103d](https://github.com/Patricoaa/ERPGrafico/commit/b50103d0a7873e3a5c5ce54ea5844843660ef8cc))
* tab precio y margen en ADR-0150 y contratos ([97d6d9f](https://github.com/Patricoaa/ERPGrafico/commit/97d6d9f43fddaf1479fcb06097c7be88ce87293e))
* tab producción en ADR-0150 y contratos ([6ddba5a](https://github.com/Patricoaa/ERPGrafico/commit/6ddba5a555b6a4f4df68a3c7cd81b161c10d57c4))
* tab suscripción en ADR-0150 y contratos ([f862aab](https://github.com/Patricoaa/ERPGrafico/commit/f862aabac34511edf4707dcb77ddf2e82f1fbd8e))
* tab ventas en ADR-0150 y contratos ([ad9656c](https://github.com/Patricoaa/ERPGrafico/commit/ad9656c06cc3fcd93c636f5a4de31768cc94e921))


### 🐛 Bug Fixes

* **inventory:** get_bom_cost por unidad producida y con precio de tercerizados ([a43066d](https://github.com/Patricoaa/ERPGrafico/commit/a43066d2f0677b7bf7ef6c11d605c91593b70487))
* **inventory:** ProductionPerformanceSelector sin consulta por componente de la BOM ([96f2d96](https://github.com/Patricoaa/ERPGrafico/commit/96f2d9603478c5c42a96755a65900e0368865581))
* **inventory:** un fabricable no se puede comprar (regla en backend y migración) ([4ee63b1](https://github.com/Patricoaa/ERPGrafico/commit/4ee63b184795e5d658a08f8e8986b1d2d0e055f6))
* **tax:** desempate por tipo DTE y emparejamiento FIFO para documentos anónimos ([b1a3b79](https://github.com/Patricoaa/ERPGrafico/commit/b1a3b791b0ccf172fc35f680dd9e0085342a3b49))

### [0.3.136](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.135...v0.3.136) (2026-11-20)


### ⚙️ Refactors

* **ui:** migra text-warning y text-success a tokens de alto contraste (ADR-0149) ([bc982f0](https://github.com/Patricoaa/ERPGrafico/commit/bc982f066b69cee892b904b7d67f294dc836d859))

### [0.3.135](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.134...v0.3.135) (2026-11-20)


### 🧪 Testing

* **governance:** actualiza allowlists en contratos de animación e imports compartidos ([433b2a2](https://github.com/Patricoaa/ERPGrafico/commit/433b2a2a56c68e961f04e06fdc2492b69e46e47d))

### [0.3.134](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.133...v0.3.134) (2026-11-20)


### 📚 Documentation

* **adr:** ADR-0149 sistema de cards de métrica (Metric, MetricStrip, ChartCard) ([3cd3e67](https://github.com/Patricoaa/ERPGrafico/commit/3cd3e67d2e65ec1f773659186d2825343a3f75b6))


### ✨ Features

* **shared:** Metric, MetricStrip y ChartCard (ADR-0149, fase 1) ([058c628](https://github.com/Patricoaa/ERPGrafico/commit/058c6287161fc4f4da876adb9ea69f10c910da45))


### ⚙️ Refactors

* **analytics:** migra analytics a Metric/MetricStrip/ChartCard (ADR-0149, oleada A) ([72995d2](https://github.com/Patricoaa/ERPGrafico/commit/72995d2a029406960b886d8f3484765fd3e5bafa))
* **finance:** migra dashboards de finanzas a Metric/MetricStrip (ADR-0149, oleada B) ([990e175](https://github.com/Patricoaa/ERPGrafico/commit/990e175a802efaf6dfe4770d517a2f036100bde0))
* migra cards de KPI hechas a mano a Metric (ADR-0149, oleada D) ([0b110ed](https://github.com/Patricoaa/ERPGrafico/commit/0b110ed91c4eb490f0cff10f0389cda46dc0a44b))
* **shared:** elimina StatCard y KPIComponents; cierra ADR-0149 ([28b3b34](https://github.com/Patricoaa/ERPGrafico/commit/28b3b34bf6f87de2cf5b2142f8987a93beda3725))
* **treasury:** migra tesorería, POS, préstamos, contactos y producción a Metric (ADR-0149, oleada C) ([a3bcfdf](https://github.com/Patricoaa/ERPGrafico/commit/a3bcfdfa1527f147db7da1f6bc996b4b879f7387))


### 🐛 Bug Fixes

* **shared:** Badge usa tokens *-text para cumplir contraste 4,5:1 ([4868d63](https://github.com/Patricoaa/ERPGrafico/commit/4868d6347275e32506ff43f1690ac26c99270f7d))

### [0.3.133](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.132...v0.3.133) (2026-11-20)


### ⚙️ Refactors

* **analytics:** AnalyticsPanelContent reusa RailNav ([efa9911](https://github.com/Patricoaa/ERPGrafico/commit/efa99111f6b03257bff6649b547311ce56aa7d74))
* **inventory:** resolve_product_price expone la regla aplicada ([2e1059a](https://github.com/Patricoaa/ERPGrafico/commit/2e1059a6aee3ed0fb22e6dcc52f3a1f6a802c1c9))
* **shared:** extrae RailNav del sidebar de perfil ([383ea00](https://github.com/Patricoaa/ERPGrafico/commit/383ea00bbd26f9b9b10b8667fcc4eee89cbe7ed8))


### 🐛 Bug Fixes

* **analytics:** copia compacta de slots del riel bajo sm y contrato de RailNav ([720c45b](https://github.com/Patricoaa/ERPGrafico/commit/720c45b9b9ae66e6bac1c10a18c35605a626c8da))
* **inventory:** abastecimiento con rendimiento de BOM, tercerizados y rechazo de valores no finitos ([113f983](https://github.com/Patricoaa/ERPGrafico/commit/113f9833d579c49bd6dc7c79704c6b930e68e072))
* **inventory:** devoluciones netas con el descuento medio y cobertura redondeada ([ee6b4a7](https://github.com/Patricoaa/ERPGrafico/commit/ee6b4a7f35b13d66a7271994d4e3a46d8ee28e9f))
* **inventory:** ícono chart-column para abrir el análisis de producto ([725127e](https://github.com/Patricoaa/ERPGrafico/commit/725127ee303f7c5903df870eb4c27b10e0966180))
* **inventory:** ingresos de insights netos de descuentos ([9dcf585](https://github.com/Patricoaa/ERPGrafico/commit/9dcf585769865dd7a1c53a079e7b3ed34534a339))
* **inventory:** KPI de consumo en OT desde el agregado y used_in_production por consumo real ([ccf12f1](https://github.com/Patricoaa/ERPGrafico/commit/ccf12f18c5e72f153444857f823b4b2c77497ffe))
* **inventory:** oculta el análisis de producto en el drawer de creación ([12eebdc](https://github.com/Patricoaa/ERPGrafico/commit/12eebdc26edad3a800f119469f78fde8343713cf))
* **inventory:** operación con rotación nula sin salidas, variación por proveedor y fechas desde hoy ([87a6a15](https://github.com/Patricoaa/ERPGrafico/commit/87a6a15e21672d35fa43f98b9d5cb8f3e1e2e8c1))
* **inventory:** rendimiento de fabricación con ingreso neto, servicios y unidades base ([7cee514](https://github.com/Patricoaa/ERPGrafico/commit/7cee5142d1a8bdd6776ceeb250997e181dcd0f5b))
* **sales:** variantes SURCHARGE con regla del padre y procedencia que no bloquea ventas ([06f6cc9](https://github.com/Patricoaa/ERPGrafico/commit/06f6cc9efd019b99b6edf1d308448dc3350ff19e))


### ✨ Features

* **inventory:** análisis de producto adaptado a las capacidades ([fd66bb8](https://github.com/Patricoaa/ERPGrafico/commit/fd66bb80fb05fa835e5ac66e91b08cdf7e983a46))
* **inventory:** análisis de producto reusa riel del perfil ([c8929c3](https://github.com/Patricoaa/ERPGrafico/commit/c8929c31a79c8c8caede5218df555993a3963d68))
* **inventory:** capacidades del producto en insights ([3f00570](https://github.com/Patricoaa/ERPGrafico/commit/3f005703d5124c70d668091524ce3a1bee286ee6))
* **inventory:** endpoint operations ([00bd5a2](https://github.com/Patricoaa/ERPGrafico/commit/00bd5a23a95eb5b9ef0d62a09c664c1c0f2ea14d))
* **inventory:** endpoint production-performance ([40237c4](https://github.com/Patricoaa/ERPGrafico/commit/40237c48df0681124c03c9613875342d6a5f358c))
* **inventory:** endpoint sales-impact del producto ([ca6a2d7](https://github.com/Patricoaa/ERPGrafico/commit/ca6a2d7bfd0dddfdc5a2dd6af08c07fd4d335e90))
* **inventory:** endpoint sourcing ([78ac24b](https://github.com/Patricoaa/ERPGrafico/commit/78ac24b53fabff3e8474824bc5d228b80d499e85))
* **inventory:** hook de abastecimiento ([56b2a98](https://github.com/Patricoaa/ERPGrafico/commit/56b2a986ddcfee26c37a2dcff001459a475a430c))
* **inventory:** hook de impacto de ventas ([6b8728e](https://github.com/Patricoaa/ERPGrafico/commit/6b8728e167a30943175d1c73c9c8c7d7b31ab867))
* **inventory:** hook de operación ([ae5cb2f](https://github.com/Patricoaa/ERPGrafico/commit/ae5cb2f1a98744cc4cc776bde3077c74669f2048))
* **inventory:** hook de rendimiento de fabricación ([e7244de](https://github.com/Patricoaa/ERPGrafico/commit/e7244de867c8bca3c37b12c1d32e691b9247bf5a))
* **inventory:** registro de tabs y KPIs por capacidades ([c806ed0](https://github.com/Patricoaa/ERPGrafico/commit/c806ed037a91caef05349e253ee165ff25a43543))
* **inventory:** selector de abastecimiento ([fb78937](https://github.com/Patricoaa/ERPGrafico/commit/fb7893703ac3b09ebf24925cf0c0160bbddc30ac))
* **inventory:** selector de impacto de ventas por producto ([de9f2eb](https://github.com/Patricoaa/ERPGrafico/commit/de9f2eb10ff3e61c774980a96969f0a3933ddedc))
* **inventory:** selector de operación (rotación y suscripciones) ([7c0db50](https://github.com/Patricoaa/ERPGrafico/commit/7c0db50aa4405730c06e49c011fe33756c3b28b4))
* **inventory:** selector de rendimiento de fabricación ([dd2dd49](https://github.com/Patricoaa/ERPGrafico/commit/dd2dd49a668355d9d4434820614938b255324c36))
* **inventory:** stock_flow agregado en insights (reemplaza kardex) ([2164654](https://github.com/Patricoaa/ERPGrafico/commit/21646543eba249f86e8d5cd5dc74fb4950375d50))
* **inventory:** tab Abastecimiento en el análisis de producto ([3bc8b5d](https://github.com/Patricoaa/ERPGrafico/commit/3bc8b5dc33e4ce566e0622fcffb5370d15072878))
* **inventory:** tab Fabricación en el análisis de producto ([ada7f45](https://github.com/Patricoaa/ERPGrafico/commit/ada7f45842b7d326783d21d398914558712133f5))
* **inventory:** tab Operación en el análisis de producto ([de01171](https://github.com/Patricoaa/ERPGrafico/commit/de01171b3ca7bc62b0364acf766d1d29ab5572cb))
* **inventory:** tab Precio y margen en el análisis de producto ([8c4852e](https://github.com/Patricoaa/ERPGrafico/commit/8c4852e0f8c60baf3aedd3b79e4a233308e48d11))
* **inventory:** unidad obligatoria, disponibilidad POS por segmento de fabricación y ajustes de precios ([84ac8d5](https://github.com/Patricoaa/ERPGrafico/commit/84ac8d5074b4ff90b311e592bdd47eeaf5a85fb0))
* **sales:** campos de procedencia de precio en SaleLine ([819f7b9](https://github.com/Patricoaa/ERPGrafico/commit/819f7b9f49340fd865bd13eb312e46a1ea05bfd3))
* **sales:** registra regla, precio de lista y origen al crear líneas de venta ([3b8f7e6](https://github.com/Patricoaa/ERPGrafico/commit/3b8f7e6e7e7d155d788a23a39e72ca66ce5defe1))


### 🚀 Maintenance

* **core:** simplifica setup_demo_data ([ea91cd7](https://github.com/Patricoaa/ERPGrafico/commit/ea91cd7edd16accc2d1aa93af595a533b3a6835e))


### 📚 Documentation

* **adr:** ADR-0144 capacidades y stock_flow en insights de producto ([3e13424](https://github.com/Patricoaa/ERPGrafico/commit/3e134242615426686b23f66850f22445efbb4887))
* **adr:** ADR-0145 precio y margen por producto ([b03ad53](https://github.com/Patricoaa/ERPGrafico/commit/b03ad537abf24fc6d65403658df1263ec5af3096))
* **adr:** ADR-0146 rendimiento de fabricación por producto ([d655724](https://github.com/Patricoaa/ERPGrafico/commit/d6557248421d37594729967786aad9c3cb3010b7))
* **adr:** ADR-0147 decisiones de abastecimiento por producto ([3a3c431](https://github.com/Patricoaa/ERPGrafico/commit/3a3c431f7416322c3db4b8ae171c9f9cc1583392))
* **adr:** ADR-0148 rotación, cobertura y suscripciones por producto ([527ccad](https://github.com/Patricoaa/ERPGrafico/commit/527ccadcb3e377ef1342782a921fe0fa63cc104f))
* capturas base de escala por módulo y resolución ([488c53f](https://github.com/Patricoaa/ERPGrafico/commit/488c53f155f1f8dba3ec5bf8e325a2a1dcfb6f4f))
* diseño de la Fase 3c-2 (rotación, cobertura y suscripciones) ([5aa0eaa](https://github.com/Patricoaa/ERPGrafico/commit/5aa0eaa278298b8797d5e2829581fee23fce3cc7))
* diseño y plan de la Fase 2 del hub de analítica (capacidades) ([39a63cc](https://github.com/Patricoaa/ERPGrafico/commit/39a63cc877d78fb83b15db1b954aa2aeff4daef6))
* diseño y plan de la Fase 3a (precio y margen por producto) ([c00d97a](https://github.com/Patricoaa/ERPGrafico/commit/c00d97a4c672d03aca85d6571dc17991feb967c0))
* diseño y plan de la Fase 3b (rendimiento de fabricación) ([4fc77dc](https://github.com/Patricoaa/ERPGrafico/commit/4fc77dc2beb3517cb7330eb4c93195649fd51707))
* diseño y plan de la Fase 3c-1 (decisiones de abastecimiento) ([1e05de3](https://github.com/Patricoaa/ERPGrafico/commit/1e05de3137f28020dbb9f48b28f7ae8d0149e2dd))
* plan de la Fase 3c-2 ([7c566fb](https://github.com/Patricoaa/ERPGrafico/commit/7c566fb15296837c7532ac04b1c6f1dd68301ab3))
* **plan:** captura de regla de precio en SaleLine (Fase 1) ([a047ea4](https://github.com/Patricoaa/ERPGrafico/commit/a047ea4654e66fe8b2de72ff18c9bc4134d93dcf))
* **sales:** procedencia de precio en SaleLine ([7fab12e](https://github.com/Patricoaa/ERPGrafico/commit/7fab12eebb6818f6fbf4c20e10dd9181082b2089))
* **spec:** diseño del hub de analítica por producto ([f3a1672](https://github.com/Patricoaa/ERPGrafico/commit/f3a1672bf89cbf7f6c5c8b391bc67a78e11c3bd2))

### [0.3.132](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.131...v0.3.132) (2026-11-19)


### 🧪 Testing

* **inventory:** usa costo entero en test de defaults de compra ([e5df29b](https://github.com/Patricoaa/ERPGrafico/commit/e5df29b53c07d25aaa6814065dbb9ec91a9ef953)), closes [#269](https://github.com/Patricoaa/ERPGrafico/issues/269)

### [0.3.131](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.130...v0.3.131) (2026-11-19)


### ⚙️ Refactors

* **tax:** separa _unlink por tipo de registro en vez de isinstance ([35ca994](https://github.com/Patricoaa/ERPGrafico/commit/35ca9943ab8c21576a4396c01c4bc027f6ac6125)), closes [#268](https://github.com/Patricoaa/ERPGrafico/issues/268)

### [0.3.130](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.129...v0.3.130) (2026-11-19)


### 🐛 Bug Fixes

* **tax:** usa formatMoneyValue en la confirmación de factura de venta ([c6c4a25](https://github.com/Patricoaa/ERPGrafico/commit/c6c4a258a66c890a9691ced684841c6164d7d960)), closes [#267](https://github.com/Patricoaa/ERPGrafico/issues/267)

### [0.3.129](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.128...v0.3.129) (2026-11-19)


### 🐛 Bug Fixes

* **sales:** precarga las facturas del listado de OV y elimina el N+1 ([583f400](https://github.com/Patricoaa/ERPGrafico/commit/583f4007882371713b4d503dc9c6678e530b65e6))

### [0.3.128](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.127...v0.3.128) (2026-11-19)


### 🧪 Testing

* **core:** actualiza tests obsoletos de audit log y permission registry ([124e976](https://github.com/Patricoaa/ERPGrafico/commit/124e976f0db04d714e5e1114e74f772085a985ef)), closes [#248](https://github.com/Patricoaa/ERPGrafico/issues/248)


### 🐛 Bug Fixes

* **tax:** elimina ramas inalcanzables con 'sale' indefinido en fiscal_match/search ([fbab9ee](https://github.com/Patricoaa/ERPGrafico/commit/fbab9ee5dd85c25666846e47c6b9824686585c13))

### [0.3.127](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.126...v0.3.127) (2026-11-19)


### 🐛 Bug Fixes

* **treasury:** alinea nombres de tareas en Celery Beat y agenda alertas faltantes ([c0956cb](https://github.com/Patricoaa/ERPGrafico/commit/c0956cb5450846b19d7124f665cd8c5ea7409572)), closes [#261](https://github.com/Patricoaa/ERPGrafico/issues/261)

### [0.3.126](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.125...v0.3.126) (2026-11-19)


### 🚀 Maintenance

* **ui:** elimina ModuleLauncher, unifica useDeviceContext y propone ADR-0142 de escala unificada ([1bab6d1](https://github.com/Patricoaa/ERPGrafico/commit/1bab6d1b2a5c5c4430ae43c28675b8cf24f0bf3b))


### 🐛 Bug Fixes

* **sales:** NC/ND disponibles para comprobante de pago (48) y habilitadas por estado POSTED ([c24a355](https://github.com/Patricoaa/ERPGrafico/commit/c24a355d8ea27f48cad16335d51998bde8774964))
* **ui:** sustituye tailwindcss-animate por tw-animate-css (rompía globals.css con --spacing dinámico) ([d21cc76](https://github.com/Patricoaa/ERPGrafico/commit/d21cc76d9eba6ac8d49c9e145232bfa5ee093c60))


### ✨ Features

* **notes:** wizard NC/ND como pestaña del espacio de trabajo + precios de compra (ADR-0143) ([7e23699](https://github.com/Patricoaa/ERPGrafico/commit/7e23699beeaf386e91effdae6b726e47fa7d00c6))
* **pos:** eje de puntero como atributo CSS y variante touch: (ADR-0142, fase 4) ([d402b7f](https://github.com/Patricoaa/ERPGrafico/commit/d402b7fb5c9b9912479bbe1fe47a79bc7690087e))
* **ui:** alturas de control por rol y guarda de Fitts sin nombres de clase (ADR-0142, fase 3) ([6f7a22a](https://github.com/Patricoaa/ERPGrafico/commit/6f7a22aaf8955069e890776a049d948c88061d47)), closes [#17](https://github.com/Patricoaa/ERPGrafico/issues/17)
* **ui:** dial de densidad --k y DensityScope (ADR-0142, fase 2) ([7dd89b1](https://github.com/Patricoaa/ERPGrafico/commit/7dd89b15534c9d87b3653bde584ea42ab84b0ac8))
* **ui:** endurece alturas de control: inventario a 0 y lint en error (ADR-0142, fase 6) ([839176a](https://github.com/Patricoaa/ERPGrafico/commit/839176a7ced41d3e0a2926de27a4c94b334a87b7))
* **ui:** escala tipográfica fluida con ventana única 1024-1440px (ADR-0142, fase 1) ([3e5f848](https://github.com/Patricoaa/ERPGrafico/commit/3e5f84812fe9024a6a1e1f1c44664872cd0f31d8))
* **ui:** migra el resto de consumidores táctiles a la variante touch: (ADR-0142, fase 4b) ([1ee80e2](https://github.com/Patricoaa/ERPGrafico/commit/1ee80e27e875cc1b4983504fe251a04d979ddff8))
* **ui:** select, badges, preferencia de densidad y lint de alturas (ADR-0142, fase 5) ([a6a0137](https://github.com/Patricoaa/ERPGrafico/commit/a6a0137614104e0006ae3c65ba546138dd43c479))


### ⚙️ Refactors

* **ui:** migra avisos hechos a mano al componente Banner ([3bda325](https://github.com/Patricoaa/ERPGrafico/commit/3bda3256f4cec4cf5461980207e0f7f2f5b3627e))


### 📚 Documentation

* **ui:** amplía el contrato component-banner con variantes y exclusiones ([fd97e5e](https://github.com/Patricoaa/ERPGrafico/commit/fd97e5e4bc7c63349354944a46f496bb7b21fee1))

### [0.3.125](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.124...v0.3.125) (2026-11-19)


### ✨ Features

* **dte:** selector de tipo en una fila y registro SII directo salvo boletas de compra ([3c179bd](https://github.com/Patricoaa/ERPGrafico/commit/3c179bded149604586ad7dbdf399933650fac75f))

### [0.3.124](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.123...v0.3.124) (2026-11-19)


### 🚀 Maintenance

* **seed:** el demo no crea OC/OV ni sus flujos derivados ([0744d6d](https://github.com/Patricoaa/ERPGrafico/commit/0744d6d269763ca8d7c16a37ba5bc0b4fa8a160f))


### 🧪 Testing

* **tax:** pruebas del motor de cuadre independientes de la hora ([e77a075](https://github.com/Patricoaa/ERPGrafico/commit/e77a0759b0ccd1bb3cd3cf842541c24080d1a0ee))


### 💅 Styling

* **tax:** espaciado del texto de última revisión del cuadre ([b9affdc](https://github.com/Patricoaa/ERPGrafico/commit/b9affdc258b2da4bca29ebfce97110184e35eaa1))
* **tax:** ruff format del paquete fiscal_match ([d528301](https://github.com/Patricoaa/ERPGrafico/commit/d528301e7d832d8e6c5f0fcd4c1fea08086a0ec7))


### 📚 Documentation

* ADR-0140 emisión automática de boletas desde TUU y RCV, con su plan ([14bd647](https://github.com/Patricoaa/ERPGrafico/commit/14bd64755056a9cac3d7a63d7d943d5a8b1c3603))
* ADR-0140 enmienda la emisión de boletas de ADR-0138 ([4c19ca2](https://github.com/Patricoaa/ERPGrafico/commit/4c19ca21039d2c608464a585ac8bfd35bbecdc68))
* ADR-0140 notas de checkout, fechas locales y umbral ([7d04f9c](https://github.com/Patricoaa/ERPGrafico/commit/7d04f9c77ca0782c17acacb7a1dbd27fcc913e49))
* ADR-0140 precisa la fecha del asiento y que TYPE_DIFF/AMBIGUOUS no se emiten; fiscal_mismatches incluye PENDING_ERP ([2763a76](https://github.com/Patricoaa/ERPGrafico/commit/2763a76fb0dd8410d11889cdf99e4e1792fe48d2))
* ADR-0141 con la ficha de cuadre en columnas ([ca64430](https://github.com/Patricoaa/ERPGrafico/commit/ca644306f90b10637454a374bade116b98239511))
* ADR-0141 cuadre unificado por grupo ([2e0ecc9](https://github.com/Patricoaa/ERPGrafico/commit/2e0ecc940dc3116c628a736272040caba46e5f6a))
* diseño de la ficha de cuadre en columnas con guardado único ([3b6ba4c](https://github.com/Patricoaa/ERPGrafico/commit/3b6ba4c540bd372de6f12442fc64384ab6a9b9fe))
* diseño y plan del cuadre unificado por grupo ([1cb34ec](https://github.com/Patricoaa/ERPGrafico/commit/1cb34eca6a004b334d3b6fb657e38bb577478c90))
* el cuadre deja de llamarse «cuadre fiscal» y los contratos apuntan a /tax/fiscal-matches/ ([a2c31cc](https://github.com/Patricoaa/ERPGrafico/commit/a2c31ccc3b3c967520317d81639736fa43db846b))
* plan de la ficha de cuadre en columnas ([222e196](https://github.com/Patricoaa/ERPGrafico/commit/222e1968908aeee06780f8b27f6ead0822fee259))
* **tax:** ADR-0141 con las reglas de efectivo, anuladas y emisión de boletas ([9908b0a](https://github.com/Patricoaa/ERPGrafico/commit/9908b0af4213f79d1abc2f5d157a39aef04d4658))


### ⚙️ Refactors

* **accounting:** crear contactos del RCV sin asignar roles ([6fa507f](https://github.com/Patricoaa/ERPGrafico/commit/6fa507fa612e210520b84efbd55edcfb919f4e65))
* elimina los vínculos de cuadre por pares ([0ebf65d](https://github.com/Patricoaa/ERPGrafico/commit/0ebf65d1cc1a45cd30ed9df4df3a798881627536))
* fichas y listas enlazan al grupo de cuadre ([e07e924](https://github.com/Patricoaa/ERPGrafico/commit/e07e92475b5377ccf5c950e331cd47c521a70340))
* listas RCV y TUU muestran el estado del grupo de cuadre ([57fcdc8](https://github.com/Patricoaa/ERPGrafico/commit/57fcdc8e589e5e80d34b5f5f4ffbe919cfe77d2c))
* **tax,dte:** mejoras visuales y de funcionamiento en registro DTE y buscador ([106dac0](https://github.com/Patricoaa/ERPGrafico/commit/106dac0f6d619761b9fc6c101a8d8a6b49b89fc5))
* **tax:** apply_changes es la única vía de escritura del cuadre ([91ac6e8](https://github.com/Patricoaa/ERPGrafico/commit/91ac6e899b5f8ea4b00d35e3b6dd9e52527eab47))
* **tax:** códigos del cuadre en su módulo y regla de tipo SII compartida ([e8761f1](https://github.com/Patricoaa/ERPGrafico/commit/e8761f182b48e21971cad302e09054aea22a38b6))
* **tax:** el cuadre por grupos deja de importar el esquema viejo ([e8912d1](https://github.com/Patricoaa/ERPGrafico/commit/e8912d1e809624f53b38eb5c829904edc3f00057))
* **tax:** elimina el cuadre por pares, sus vistas, la tarea y sus tests ([db92480](https://github.com/Patricoaa/ERPGrafico/commit/db92480ffb7e90029dec83d677831e9681c417bf))
* **tax:** FiscalMatchRun.latest_finished ignora las corridas fallidas ([4620d9d](https://github.com/Patricoaa/ERPGrafico/commit/4620d9d6e1f7561de49a15f3709fa010e8acbd5b))
* **tax:** la alimentación desde el RCV trabaja sobre el grupo ([1ad046d](https://github.com/Patricoaa/ERPGrafico/commit/1ad046db2120fb3f4aea7ff121c3938e3171aa1d))
* **tax:** quita del frontend la vista, la API y los tipos del cuadre por pares ([3e1daef](https://github.com/Patricoaa/ERPGrafico/commit/3e1daef15b2bd139db6c24e4fd0acd1810434513))
* **tax:** retira el resumen mensual y los pendientes de folio del cuadre ([6030357](https://github.com/Patricoaa/ERPGrafico/commit/603035714607c7cf002493dfc2d3a9c9a1868be5))


### 🐛 Bug Fixes

* **accounting:** consolidate rcv summaries by dte_type to avoid false mismatch warnings ([769ca1e](https://github.com/Patricoaa/ERPGrafico/commit/769ca1ef1fc71361d05dda8f77ac157003504186))
* **accounting:** corrige impirtAction en importaciones RCV ([0143f26](https://github.com/Patricoaa/ERPGrafico/commit/0143f26fe5c36fa401f737e70ce7033e97291a1e))
* **billing:** el asiento del borrador toma la fecha fiscal al emitir y las ventas se fechan en hora local ([7256d6c](https://github.com/Patricoaa/ERPGrafico/commit/7256d6c26dd8aedc835e8a9a55fd9623f0785bca))
* **billing:** el checkout reutiliza el documento existente aunque esté en borrador ([1211e40](https://github.com/Patricoaa/ERPGrafico/commit/1211e40670268cba560b8e6fee1be98f94c4a5c0))
* **core:** fechas de negocio en hora local en lugar de UTC ([3fca390](https://github.com/Patricoaa/ERPGrafico/commit/3fca390268765bb520ce5c8952fc994b610e1aee))
* el seguimiento del grupo cubre la alimentación y el control de dirección usa ToggleGroup ([6d5b308](https://github.com/Patricoaa/ERPGrafico/commit/6d5b30897df8054c9e082f43ceec90de18eef63e))
* **entity-view:** traducir tags con dominio en los encabezados de agrupación ([1bc4ea4](https://github.com/Patricoaa/ERPGrafico/commit/1bc4ea4895b9734a54b42de43c248f923bb016d4))
* **inventory:** usa el icono real de la categoría en CategorySelector ([cb0b643](https://github.com/Patricoaa/ERPGrafico/commit/cb0b643739d0d06a489338a0b0b128bd7a127783))
* **tax:** «Ir al cuadre» muestra ventas y compras ([4e2bb6d](https://github.com/Patricoaa/ERPGrafico/commit/4e2bb6db4c0c2e226e8b4722b0ee743bbce4a0b2))
* **tax:** aserción de unicidad de cobro compatible con SQLite ([e3fb32f](https://github.com/Patricoaa/ERPGrafico/commit/e3fb32fef0a4c3d410b92b2feed07ce93683ddf1))
* **tax:** boletas RCV no duplican grupo tras el folio y usan días locales completos ([20beb47](https://github.com/Patricoaa/ERPGrafico/commit/20beb477551d72f4dea882ffaf5e6ea2ac3ad439))
* **tax:** borra la entrada de Beat de la tarea retirada y unifica helpers ([41af0e9](https://github.com/Patricoaa/ERPGrafico/commit/41af0e90dfd7054e9ce54bc24056002a42c27641))
* **tax:** búsqueda del cuadre sin grupos excluidos, sin N+1 y con la regla de cobro libre única ([25fba41](https://github.com/Patricoaa/ERPGrafico/commit/25fba418d6cfeb244082152c79b90615a41c7453))
* **tax:** direccion del cuadre en minusculas y mutaciones de borrador sobre useGroupMutation ([cf17e41](https://github.com/Patricoaa/ERPGrafico/commit/cf17e41887ce25c6ca2ba60dc47078f37de54c2f))
* **tax:** el 48 esperado ignora ventas reversadas y facturas anuladas ([80fac8f](https://github.com/Patricoaa/ERPGrafico/commit/80fac8f61f02a61387508999c51f9b3c9be96ee6))
* **tax:** el candado del cuadre fiscal usa un token propio y la tarea tiene límite blando de 520 s ([b5ee9bb](https://github.com/Patricoaa/ERPGrafico/commit/b5ee9bb95231fa11dd0236056ec43c695286085a))
* **tax:** el cobro que conserva una venta re-cuadrada no se entrega a otra ([93cbf3b](https://github.com/Patricoaa/ERPGrafico/commit/93cbf3b94a2654db450bcb581e776c6ae3c5b27a))
* **tax:** el cuadre marca los grupos tocados en cada paso y une rangos de sincronización ([2e06146](https://github.com/Patricoaa/ERPGrafico/commit/2e06146636f239dc50a1de4fcf85c925e3269d8a))
* **tax:** el efectivo solo espera venta TUU en boletas y la sincronización se lee por días de cobro ([6f274dc](https://github.com/Patricoaa/ERPGrafico/commit/6f274dcf804649471557195769ad3432b63f0a6d))
* **tax:** ficha de cuadre — cabecera completa, pagos fuera de la tarjeta y cambios en espera visibles ([8df457d](https://github.com/Patricoaa/ERPGrafico/commit/8df457d4ae5b14d1f72b3b537d514e83ae436a21))
* **tax:** la boleta ambigua se resuelve desde su grupo huérfano ([26c1cc3](https://github.com/Patricoaa/ERPGrafico/commit/26c1cc3f1456bdd16ce1b11c52b75ecfef3489f2))
* **tax:** la búsqueda del cuadre ofrece todo pago libre compatible ([e805d50](https://github.com/Patricoaa/ERPGrafico/commit/e805d500196754d709a9a45873f17aabda4d5aae))
* **tax:** la búsqueda ERP del cuadre admite acumular ventas TUU y RCV de boletas ([65c3623](https://github.com/Patricoaa/ERPGrafico/commit/65c362398e148e3279275c5c6d653223925c3fe4))
* **tax:** la emisión automática solo toma vínculos MATCHED y re-lee el borrador bajo row-lock ([cb60eff](https://github.com/Patricoaa/ERPGrafico/commit/cb60eff9095e4afe0dcf6ea4d06f28fafb3cfc1e))
* **tax:** la ficha de cuadre elige pagos según el monto y usa la guarda global ([0b60442](https://github.com/Patricoaa/ERPGrafico/commit/0b60442b0fd8e2d697351ed6d4dce451e1d4c22e))
* **tax:** la ficha del cuadre distingue un grupo que ya no existe ([b2e61d8](https://github.com/Patricoaa/ERPGrafico/commit/b2e61d86d0eee11098e2170dbb87956cfa1eb60e))
* **tax:** la ficha del cuadre sigue al grupo resultante y permite elegir el pago ([dc1b676](https://github.com/Patricoaa/ERPGrafico/commit/dc1b676c241a41a5156ef99e2677f9581248d088))
* **tax:** la ruta anterior del cuadre conserva la query y «Ver cuadre» es type=button ([ec94236](https://github.com/Patricoaa/ERPGrafico/commit/ec9423697618ff2ec1d23e046b1ed9c156985068))
* **tax:** la unión manual aplica las reglas del cuadre en el servidor ([6c3b601](https://github.com/Patricoaa/ERPGrafico/commit/6c3b601ba15bc23c22c8061dcbe9b372ade6fe7d))
* **tax:** la unión manual del cuadre respeta el candado del motor ([4b38ca6](https://github.com/Patricoaa/ERPGrafico/commit/4b38ca60383b746bbdd916224c5a3756cfb40aff))
* **tax:** la venta TUU en efectivo solo respalda boletas 39/41 ([9807839](https://github.com/Patricoaa/ERPGrafico/commit/980783910e459ccbb925ceb69ff52a21df372be7))
* **tax:** las boletas 39/41 solo se emiten con el RCV cuadrado ([6e2378f](https://github.com/Patricoaa/ERPGrafico/commit/6e2378f1df57240222eea4b7fb41ac078acd9913))
* **tax:** los errores de reglas del cuadre usan el sobre de errores del repositorio ([572bd4f](https://github.com/Patricoaa/ERPGrafico/commit/572bd4f922f876d9958d02908eff7f64ef6c3098))
* **tax:** los filtros por defecto del cuadre se escriben en la URL ([9a1a6d2](https://github.com/Patricoaa/ERPGrafico/commit/9a1a6d2d3dab46adb32ca7627aa685abcde4a210))
* **tax:** los invariantes del repo vuelven a pasar en el cuadre ([4a0a6f5](https://github.com/Patricoaa/ERPGrafico/commit/4a0a6f5bf193689774b85aaaec0dec962d70f2cd))
* **tax:** nombres sin «fiscal» y test de unicidad de cobro más estricto ([df376da](https://github.com/Patricoaa/ERPGrafico/commit/df376daeba687006025ae18bcb56caebb3c87ce1))
* **tax:** reintento manual de emisión y error legible en el cuadre ([101c1d5](https://github.com/Patricoaa/ERPGrafico/commit/101c1d5381ab4c96efa8edc434465475f042c2fa))
* **tax:** resúmenes cuentan solo borradores de una orden de venta ([43e1857](https://github.com/Patricoaa/ERPGrafico/commit/43e18570abd87775f689f8710ef0f1f8ffad3eec))
* **tax:** tests de ramas del cuadre y helper único del RUT de contraparte ([d187bc1](https://github.com/Patricoaa/ERPGrafico/commit/d187bc100baaf129ffbbb3dc309cb3a31f89d8b2))
* **tax:** una corrida fallida del cuadre no avanza la marca de cambios ([f83b023](https://github.com/Patricoaa/ERPGrafico/commit/f83b023f97193f4f48d80ecce4f1ec6106791762))
* **tax:** una venta TUU anulada deja de respaldar su cobro ([3b54106](https://github.com/Patricoaa/ERPGrafico/commit/3b5410651fdf16aa0493b12690c006ba176d4a03))
* **treasury:** la sincronización TUU no se solapa y los intervalos cortos revisan solo ayer y hoy ([20feb59](https://github.com/Patricoaa/ERPGrafico/commit/20feb599f6d44e25773841681ccd699ad636522b))
* **treasury:** la sincronización TUU recupera ejecuciones RUNNING colgadas tras 60 minutos ([ae27081](https://github.com/Patricoaa/ERPGrafico/commit/ae270811dbe71be2e98fff4e84f4c442e071aa40))
* **treasury:** umbral de sincronización colgada según reintentos ([89c7247](https://github.com/Patricoaa/ERPGrafico/commit/89c7247019d84be6295f7de8aac4afefcdaf2399))


### ✨ Features

* **accounting:** crear contactos desde importaciones RCV ([368a187](https://github.com/Patricoaa/ERPGrafico/commit/368a18768a55f397fec3bd6973c7ea5b98d818a0))
* **billing:** boletas y comprobantes sin folio nacen en borrador (ADR-0140 D1) ([bf13b1d](https://github.com/Patricoaa/ERPGrafico/commit/bf13b1d0c21405ffba4660c08add71c592f91bf5))
* **hooks:** useDraftDirtyGuard, la guarda de cambios sin guardar para borradores sin formulario ([6b8912c](https://github.com/Patricoaa/ERPGrafico/commit/6b8912c81ce28bcc6309f460223fe74dd235105a))
* **sales:** mostrar contacto relacionado de OT en desglose de productos de OV ([c583afb](https://github.com/Patricoaa/ERPGrafico/commit/c583afbca45f93a338c30839578a259129987a9e))
* **tax,billing,sales,purchasing,notes:** registro de DTE asistido por cuadre fiscal y componentes unificados ([4e3af6b](https://github.com/Patricoaa/ERPGrafico/commit/4e3af6b438a21fe5f6ef69db2ce56f53491b214b))
* **tax:** «Con advertencias» y el RUT distinto queda como advertencia del cuadre ([460dffe](https://github.com/Patricoaa/ERPGrafico/commit/460dffe36380fdcf095b4a084bdc2fe03507a3dd))
* **tax:** API del cuadre por grupo con unión manual ([ce04db7](https://github.com/Patricoaa/ERPGrafico/commit/ce04db7761340788926efd6602ea2790de1ced56))
* **tax:** boletas pendientes de folio con motivo y reintento espaciado ([cd5c99b](https://github.com/Patricoaa/ERPGrafico/commit/cd5c99b874c1ea8b7f9b8839a276d0f879361ae4))
* **tax:** boletas RCV entran al grupo vía la venta TUU o el folio ([227ad12](https://github.com/Patricoaa/ERPGrafico/commit/227ad12b1635ca9f864bb4b0cf8f4dd9197ef6a8))
* **tax:** borrador de cambios del cuadre ([23d31c6](https://github.com/Patricoaa/ERPGrafico/commit/23d31c6c7737ded0bf0348bf6e3ba0a63b70e760))
* **tax:** búsqueda de candidatos del cuadre con puntaje ([d571ebf](https://github.com/Patricoaa/ERPGrafico/commit/d571ebf1c29650d627d259c15c6c82dc9953a4e3))
* **tax:** cliente de búsqueda y guardado del cuadre ([2b5eea9](https://github.com/Patricoaa/ERPGrafico/commit/2b5eea93d791a1dacb53f981cd725f4f3c1fb15e))
* **tax:** cliente del cuadre por grupo ([893b53c](https://github.com/Patricoaa/ERPGrafico/commit/893b53ca46cfea0ccfa66b1e0c66f9513d10720d))
* **tax:** cruce TUU-RCV para facturas, corrección tuu_state en DTE 33 y creación de factura desde cuadre ([c4517d9](https://github.com/Patricoaa/ERPGrafico/commit/c4517d991a7776593d5339e320d1c17bf437a95e))
* **tax:** cuadre fiscal automático cada 10 minutos (ADR-0140 D4) ([0a1c225](https://github.com/Patricoaa/ERPGrafico/commit/0a1c2252c4cbc6e62ae3201353a4c968a24a95cf))
* **tax:** el cuadre crea un grupo por documento y por registro huérfano ([c098360](https://github.com/Patricoaa/ERPGrafico/commit/c09836090e2a0ad4329b9614b4e882dff29d6903))
* **tax:** el cuadre incluye borradores sin folio y marca boletas sin documento ERP (ADR-0140 D2, D5) ([a8825dd](https://github.com/Patricoaa/ERPGrafico/commit/a8825ddbc9bc2b5d8bc65f1f28dc2fabed4a92fe))
* **tax:** el cuadre une cada venta TUU con su pago, no con el total ([7bae7b7](https://github.com/Patricoaa/ERPGrafico/commit/7bae7b74eb26fd88422679f46d362d15e442d74a))
* **tax:** emisión automática de boletas y comprobantes con folio RCV o id TUU (ADR-0140 D3) ([b0f1833](https://github.com/Patricoaa/ERPGrafico/commit/b0f1833da27ff4a2d279fd7b73f4c5a8cbe9f1ff))
* **tax:** endpoint de guardado del cuadre y retiro de las uniones sueltas ([01e5923](https://github.com/Patricoaa/ERPGrafico/commit/01e5923fc7ce28607ec56d41f12de2ff21374503))
* **tax:** estados de cada parte del grupo de cuadre ([3ed5c8e](https://github.com/Patricoaa/ERPGrafico/commit/3ed5c8e4636d75210082032ecb1947e024ea6223))
* **tax:** estados de parte y de grupo del cuadre ([d7a431d](https://github.com/Patricoaa/ERPGrafico/commit/d7a431d7124bd28d9e76f786396290ee55cc9afa))
* **tax:** facturas y notas del RCV entran al grupo por clave fiscal ([87f5561](https://github.com/Patricoaa/ERPGrafico/commit/87f55617c989b7035885600ad17f1270985ab922))
* **tax:** ficha de cuadre en columnas con guardado único ([e073a90](https://github.com/Patricoaa/ERPGrafico/commit/e073a9010cfd1cbda9c31b89160af32180e694ea))
* **tax:** ficha del grupo de cuadre con unión manual de los 3 registros ([98ff051](https://github.com/Patricoaa/ERPGrafico/commit/98ff05188e59e729e8910542baf447a7c13defd8))
* **tax:** guardado atómico de los cambios del cuadre ([664032f](https://github.com/Patricoaa/ERPGrafico/commit/664032f9ef957f39953c93217825f74ede4738e5))
* **tax:** la búsqueda de ventas TUU anuncia el RCV que viaja con ellas ([d5cff41](https://github.com/Patricoaa/ERPGrafico/commit/d5cff41cad35071a4f0d742f91dbafe96b145641))
* **tax:** la emisión automática lee el grupo de cuadre ([467d79c](https://github.com/Patricoaa/ERPGrafico/commit/467d79c7294d171189f02b6c0e6fe2d7c3b36cdc))
* **tax:** migra los vínculos de cuadre existentes a grupos ([51b7ce8](https://github.com/Patricoaa/ERPGrafico/commit/51b7ce8e29bd195b4a66333f6a02128c63cb8209))
* **tax:** modelo FiscalMatch (grupo de cuadre) ([8266c2e](https://github.com/Patricoaa/ERPGrafico/commit/8266c2eda7ea27aa9ce8179d824dacd9c71bc5d6))
* **tax:** motor único del cuadre cada 10 minutos, sin meses ([4aaccf7](https://github.com/Patricoaa/ERPGrafico/commit/4aaccf7b237bd8acf2d1c8b416c92e88a64524e2))
* **tax:** página Cuadre por grupos sin meses ([362a6d7](https://github.com/Patricoaa/ERPGrafico/commit/362a6d7d72256485110480d3a505f5872c836f31))
* **tax:** puntaje de coincidencia del cuadre ([abfb0d6](https://github.com/Patricoaa/ERPGrafico/commit/abfb0d60a027fcac9fa7f58c3dd671160c8cb9ec))
* **tax:** resumen mensual con el 48 esperado de facturas con tarjeta ([8315188](https://github.com/Patricoaa/ERPGrafico/commit/8315188e2b4037e04fdd07bfe70accca821a4407))
* **tax:** sección de boletas pendientes de folio en el cuadre ([caf55fd](https://github.com/Patricoaa/ERPGrafico/commit/caf55fdfb5a2f4a0f6000285c0291657baf5e49b))
* **tax:** unifica el cuadre por dirección y concentra los filtros ([1a81606](https://github.com/Patricoaa/ERPGrafico/commit/1a816067f9108fa0f14230e4a922154bfac43afc))
* **treasury:** sincronización TUU con intervalo en minutos, horas o días (ADR-0140 D6) ([624a142](https://github.com/Patricoaa/ERPGrafico/commit/624a1422e944fde367174a4a86779dab4a0363f9))
* **treasury:** vista de importaciones de ventas TUU y «Importar ahora» en RCV ([17ee446](https://github.com/Patricoaa/ERPGrafico/commit/17ee4461ff2489909a5b712539c2745f335e0599))

### [0.3.123](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.122...v0.3.123) (2026-11-16)

### [0.3.122](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.121...v0.3.122) (2026-11-16)

### [0.3.121](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.120...v0.3.121) (2026-11-16)

### [0.3.120](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.119...v0.3.120) (2026-11-16)

### [0.3.119](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.118...v0.3.119) (2026-11-16)

### [0.3.118](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.117...v0.3.118) (2026-11-16)

### [0.3.117](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.116...v0.3.117) (2026-11-16)


### 🚀 Maintenance

* **seed:** clean prior-period demo data and add dynamic-price service ([8f90ae3](https://github.com/Patricoaa/ERPGrafico/commit/8f90ae3cb3d11ef78e85dde95f3d9823b4d52982))

### [0.3.116](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.115...v0.3.116) (2026-11-16)


### ⚙️ Refactors

* **treasury:** mapa de cuadre fiscal en lib y hooks de vínculo TUU en treasury ([0e094eb](https://github.com/Patricoaa/ERPGrafico/commit/0e094eba8c5d2dac2c91f4ded9bd5e6070d4a839))


### 🧪 Testing

* **tax:** cubre factura tomada por otra fila RCV y limpieza de vínculos fuera de la selección ([93b2238](https://github.com/Patricoaa/ERPGrafico/commit/93b2238ef56db60b1641d9ed68cb4c4927dc9f6e))
* **tax:** integración checkout POS mixto → cuadre TUU por porción ([8963f90](https://github.com/Patricoaa/ERPGrafico/commit/8963f901fea422e1d8765dedc0e4dad403fe41cf))


### ✨ Features

* **accounting:** API REST de importación RCV ([785a227](https://github.com/Patricoaa/ERPGrafico/commit/785a227aff80cd600bb229fda6f3aa1058f47d3b))
* **accounting:** capa de datos y navegación RCV en frontend ([e83f396](https://github.com/Patricoaa/ERPGrafico/commit/e83f3969c5ce7eadb55c2f3f9ab92dd56782e779))
* **accounting:** cliente HTTP de SimpleAPI RCV ([fe7b137](https://github.com/Patricoaa/ERPGrafico/commit/fe7b137b47bcf7ea336ea4643e57580a6ae2433d))
* **accounting:** configuración RCV / SII con API keys ([6b11e6a](https://github.com/Patricoaa/ERPGrafico/commit/6b11e6a72e998b2d249c1826f19f06e903ca465f))
* **accounting:** historial de importaciones RCV e importación manual ([ddc6f63](https://github.com/Patricoaa/ERPGrafico/commit/ddc6f639be11d0b0aba529b77104ddfcb935a000))
* **accounting:** listados RCV de compras y ventas con ficha ([e152660](https://github.com/Patricoaa/ERPGrafico/commit/e152660733adb77a42733e387ee37d7dec5aadb3))
* **accounting:** modelos de importación RCV (SimpleAPI) ([dd47557](https://github.com/Patricoaa/ERPGrafico/commit/dd47557e52adce8031577bc74c8fb40842c4e4ed))
* **accounting:** normalizador de respuestas RCV ([badc3b0](https://github.com/Patricoaa/ERPGrafico/commit/badc3b08cd4e60a5c05fc589c536321dc6ec8494))
* **accounting:** pestaña de cuadre fiscal y vínculo manual en documentos RCV ([cec1ca8](https://github.com/Patricoaa/ERPGrafico/commit/cec1ca8f38a1a6741da50e81d1f41e250bce369a))
* **accounting:** programación y tareas Celery de importación RCV ([c0d56ad](https://github.com/Patricoaa/ERPGrafico/commit/c0d56ad38fd8506c3f6bbdb8f08bb45b651e9f8b))
* **accounting:** servicio de importación RCV con rotación de API keys ([894af14](https://github.com/Patricoaa/ERPGrafico/commit/894af14e41eceed3d581c0cf633cc5d9804c9fd9))
* **accounting:** vínculo manual y filtro por estado de cuadre en documentos RCV ([447ce33](https://github.com/Patricoaa/ERPGrafico/commit/447ce33221e571c4899ea679879247f6a84de934))
* **billing:** checkout POS deriva 39/48 del pago y divide el pago mixto (ADR-0138 D3) ([fe17ecc](https://github.com/Patricoaa/ERPGrafico/commit/fe17ecc434e00e302004a02bff7b0831e408832e))
* **billing:** clave fiscal de Invoice y dirección fiscal única (ADR-0138 D2) ([8eb8fd9](https://github.com/Patricoaa/ERPGrafico/commit/8eb8fd9e314c2280981df1da0b87b87a29fd6c04))
* **billing:** facturas por porción y boletas POS sin folio inventado (ADR-0138 D3) ([3332375](https://github.com/Patricoaa/ERPGrafico/commit/33323755adafe69c84bd864aa762de217373c37e))
* **billing:** reparto proporcional de líneas para documentos divididos ([bf201cd](https://github.com/Patricoaa/ERPGrafico/commit/bf201cd466994bb3d4422f4f31dc5c9dd81556b6))
* **billing:** resolver del documento de venta según medio de pago (ADR-0138 D3) ([35db0c4](https://github.com/Patricoaa/ERPGrafico/commit/35db0c42204363360c4f7d94aa592774c29d768d))
* **core:** estados de cuadre fiscal y campos de vínculo en TUU/RCV (ADR-0138 D6) ([f4fedf2](https://github.com/Patricoaa/ERPGrafico/commit/f4fedf2c171cff8068f548d21c8d16ea6d408514))
* **core:** reloj de depuración para desarrollo (ADR-0139 D4) ([bcf3c58](https://github.com/Patricoaa/ERPGrafico/commit/bcf3c58a147f671494dbb173395fa8865b9c33f4))
* **inventory:** open product analytics as modal from product drawer ([54dc762](https://github.com/Patricoaa/ERPGrafico/commit/54dc7626d4d6cab0fd741bcea6d3509be8560ff9))
* **sales:** checkout informa los documentos generados por pago mixto ([91bc0f2](https://github.com/Patricoaa/ERPGrafico/commit/91bc0f2cd3d0e4674d5f720ec70fb84f5bf6f34b))
* **settings:** pantalla de depuración con reloj del servidor, banner y guía de uso ([3919bf3](https://github.com/Patricoaa/ERPGrafico/commit/3919bf35bb82625f9d976dbf53d4d4f842acf0cd))
* **tax:** API de cuadre TUU y disparo tras sincronizar ([1e50c24](https://github.com/Patricoaa/ERPGrafico/commit/1e50c24200bffacaea25438c24ab803c3f1dc0b6))
* **tax:** boletas del RCV emparejadas con la venta TUU por día y monto (ADR-0139 D1-D2) ([39ffdc8](https://github.com/Patricoaa/ERPGrafico/commit/39ffdc8432fb5c8d79ef036b1d4dd489362a417e))
* **tax:** cuadre de ventas TUU contra documentos POS (ADR-0138 D4) ([e033abc](https://github.com/Patricoaa/ERPGrafico/commit/e033abc0859a772f4b7d513c8c2c251b4216f730))
* **tax:** cuadre del RCV contra facturas y notas del ERP (ADR-0138 D5) ([93c7c4b](https://github.com/Patricoaa/ERPGrafico/commit/93c7c4bc3a7b2c4133c9d60358155181c185c894))
* **tax:** diferencias del cuadre fiscal como pendiente sugerido del cierre (ADR-0138 D7) ([b25dfd5](https://github.com/Patricoaa/ERPGrafico/commit/b25dfd540bcdfb9f3b04a396099eb0e254a20fde))
* **tax:** el cuadre de boletas corre tras TUU, RCV y vínculos manuales (ADR-0139 D3) ([829619c](https://github.com/Patricoaa/ERPGrafico/commit/829619c5268ae985d7deb6af8ba217be243c4ce4))
* **tax:** el RCV completa borradores de compra y crea borradores desde OC (ADR-0138 D8) ([d534faa](https://github.com/Patricoaa/ERPGrafico/commit/d534faa8059576a3a0fb9e4858152a01b95d27e0))
* **tax:** el RCV completa borradores de compra y crea borradores desde OC (ADR-0138 D8) ([ffc19b6](https://github.com/Patricoaa/ERPGrafico/commit/ffc19b61a08de45a09897785602ab0d86c79f9f3))
* **tax:** reporte de cuadre fiscal por período ([76f6e49](https://github.com/Patricoaa/ERPGrafico/commit/76f6e49d292d60ae8cac2ce12c341da730408d28))
* **tax:** reporte y fichas muestran el cruce boleta SII ↔ venta TUU ([96da4c3](https://github.com/Patricoaa/ERPGrafico/commit/96da4c39f9c65757c7be859061a28be292a5e010))
* **tax:** reporte y fichas muestran el cruce boleta SII ↔ venta TUU ([218cbec](https://github.com/Patricoaa/ERPGrafico/commit/218cbec84576f4207bea1a6ed1cf60d27e4c02e7))
* **treasury:** estado de cuadre y vínculo manual en ventas TUU ([b938eda](https://github.com/Patricoaa/ERPGrafico/commit/b938eda2f5ddc8a3c6a23a98f998c64eaaf9c273))


### 📚 Documentation

* **accounting:** diseño y plan de importación RCV vía SimpleAPI ([ef4dad5](https://github.com/Patricoaa/ERPGrafico/commit/ef4dad5cbada8fe2f30ac8d0248b3295097ccff2))
* ADR-0138 registro DTE local con control fiscal externo y plan de implementación ([1f78a71](https://github.com/Patricoaa/ERPGrafico/commit/1f78a719b9bdd672095acdba5f43e3f89272ee80))
* ADR-0139 agrega la pantalla y el endpoint de depuración del reloj ([4c2bfbd](https://github.com/Patricoaa/ERPGrafico/commit/4c2bfbde965bfa37ab04ead1f9307cf36f0a7a48))
* ADR-0139 cuadre de boletas RCV vía TUU y reloj de depuración, con su plan ([a147fcb](https://github.com/Patricoaa/ERPGrafico/commit/a147fcba3cb65d309d063508423e1fc5f6c61778))
* ADR-0139 enmienda el cuadre de boletas de ADR-0138 ([0d62e87](https://github.com/Patricoaa/ERPGrafico/commit/0d62e874605d3e60f8be2bc714490f2a01b998a6))
* corrige cuerpos de los endpoints de cuadre y marca preguntas resueltas en ADR-0138 ([677f94b](https://github.com/Patricoaa/ERPGrafico/commit/677f94be0aad80b7285d052350bfeee8d82a5e71))
* corrige playbook del reloj (.env.dev, Celery, JWT) y ADR-0139 (etiqueta, despliegue) ([9f35631](https://github.com/Patricoaa/ERPGrafico/commit/9f356315af4b76d38c6801d69d70a505f362bed8))
* resolución de preguntas abiertas de ADR-0138 y excepción de folio en ADR-0084 ([eece3b1](https://github.com/Patricoaa/ERPGrafico/commit/eece3b1af12ecc54394b4a292bb275982b3f6e50))
* **tax:** ADR-0138 D2 describe la regla real de dirección fiscal ([f1dcce6](https://github.com/Patricoaa/ERPGrafico/commit/f1dcce6090f517d781614bcbe9e1177477a30167))


### 🐛 Bug Fixes

* **accounting:** ajustes de la UI del RCV tras la revisión final ([31bdc30](https://github.com/Patricoaa/ERPGrafico/commit/31bdc30539d3e245decb163666b0217d1e4c5da8))
* **accounting:** documentos RCV sin cargar raw ni raw_response de importaciones ([48ff67b](https://github.com/Patricoaa/ERPGrafico/commit/48ff67ba368af6804b43205e543b5e23922b291d))
* **accounting:** marcar hooks RCV como client para importarlos desde páginas server ([ed4a96f](https://github.com/Patricoaa/ERPGrafico/commit/ed4a96f8eb59306f96daf75c759996f9455ff43b))
* **accounting:** marcar sub-pestañas RCV activas en el encabezado de Contabilidad ([afff2ea](https://github.com/Patricoaa/ERPGrafico/commit/afff2eae76c40528aac6d905bb50cd08211a52ae))
* **accounting:** RCV detalle vacío como descuadre, ejecución solo desde QUEUED y logs sin secretos ([acdfaa8](https://github.com/Patricoaa/ERPGrafico/commit/acdfaa899cf5f964148df216c70e4e832801aabd))
* **accounting:** redactar secretos RCV también escapados como JSON ([49cf0c7](https://github.com/Patricoaa/ERPGrafico/commit/49cf0c791b2ecfad670e3f22147cc1a304fa4d70))
* **accounting:** robustez de la importación RCV ([b8ff609](https://github.com/Patricoaa/ERPGrafico/commit/b8ff60904cbe66cfd67201da4003c2b70f667871))
* **billing:** el plan de boleta con total cero conserva un documento principal ([500d065](https://github.com/Patricoaa/ERPGrafico/commit/500d0657da5553781ef57d93fd51604fa03171c7))
* **billing:** un comprobante de pago (48) por cada porción integrada ([e995fe8](https://github.com/Patricoaa/ERPGrafico/commit/e995fe860035e27d440367ba00bc26289f4cfafa))
* **core:** la auditoría documental exime boletas y 48 del POS sin folio ([235b39a](https://github.com/Patricoaa/ERPGrafico/commit/235b39a28471c3592f95e724e0dfd274a88550f4))
* **core:** leeway JWT con reloj de depuración y boletas manuales no se pisan al propagar ([ced5f20](https://github.com/Patricoaa/ERPGrafico/commit/ced5f20b8525e0566e3afca78e87ddce0c59232d))
* **inventory:** StockReport importa ProductAnalyticsModal tras el renombre ([b304f67](https://github.com/Patricoaa/ERPGrafico/commit/b304f675e4c66f8faf0b78dd2acef6554fc4021d))
* **inventory:** update product analytics imports after modal rename ([5ccc992](https://github.com/Patricoaa/ERPGrafico/commit/5ccc9923d28a64e59e3f3a3715a805e126bd4743))
* **settings:** banner del reloj en el flujo y sondeo solo con herramientas de depuración ([a4f67de](https://github.com/Patricoaa/ERPGrafico/commit/a4f67ded8ea5b3bc59bb2ddb07e234a1777c59d4))
* **settings:** offset_seconds del reloj es nullable y la vista explica la sesión ([a8bfc24](https://github.com/Patricoaa/ERPGrafico/commit/a8bfc244c3fb35bb84981e67d5d042f0bf8a978d))
* **tax:** confirma folio y totales antes de emitir y pule los drawers del cuadre ([631981a](https://github.com/Patricoaa/ERPGrafico/commit/631981a304b9c04baedea6a8bbd413ee8101867d))
* **tax:** el borrador emitido desde el RCV debe ser del mismo proveedor y tipo ([b6fafca](https://github.com/Patricoaa/ERPGrafico/commit/b6fafca8eb17027c427f5382182f32131117eac6))
* **tax:** las ventas TUU vecinas al borde del rango compiten por la factura ([047699c](https://github.com/Patricoaa/ERPGrafico/commit/047699c95220edd38776de5bbbb4837431fb4e44))
* **tax:** reevalúa vínculos manuales caídos, factura exenta TUU y ONLY_ERP sin RCV ([564bade](https://github.com/Patricoaa/ERPGrafico/commit/564baded82527065af3103258edb5a2616f0ad45))
* **tax:** venta TUU sin boleta SII solo se cuenta con RCV importado y desde el inicio del cuadre ([66ca682](https://github.com/Patricoaa/ERPGrafico/commit/66ca682d2a72796e67c359964743dd83c2a2c2cb))


### 🚀 Maintenance

* **dev:** habilita el reloj de depuración en .env.dev (ADR-0139) ([b67a35b](https://github.com/Patricoaa/ERPGrafico/commit/b67a35b98f50c95f75e5e80f7f2062c1572b771c))

### [0.3.115](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.114...v0.3.115) (2026-11-14)


### 🐛 Bug Fixes

* **documents:** agregar cursor-pointer a DocumentRefLink para feedback hover en enlaces documentales ([2a06f35](https://github.com/Patricoaa/ERPGrafico/commit/2a06f355691fd558647ae78722786cb77da632fd))

### [0.3.114](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.113...v0.3.114) (2026-11-14)


### ✨ Features

* **billing:** renombrar columnas de orden a OV y OCS y ubicar OV/OCS y OT luego de subtotal neto ([2cb47f1](https://github.com/Patricoaa/ERPGrafico/commit/2cb47f160451e63a33613600c423e8be79d19d2f))

### [0.3.113](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.112...v0.3.113) (2026-11-14)


### ✨ Features

* **billing:** mostrar orden de origen en tabla de líneas de factura antes de OT ([c8a5c2a](https://github.com/Patricoaa/ERPGrafico/commit/c8a5c2a83d47f3f1b472df322da9904464344e62))

### [0.3.112](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.111...v0.3.112) (2026-11-14)


### 🧪 Testing

* **treasury:** rango diario vacío independiente de la fecha real ([f9aa200](https://github.com/Patricoaa/ERPGrafico/commit/f9aa2000a8d0a5f085f92bbb6baab30dba54f1bd))


### ⚙️ Refactors

* promover useIdempotencyKey a hooks compartidos ([fac585d](https://github.com/Patricoaa/ERPGrafico/commit/fac585ded1ad3920cd275373575bcaa48f2a3be8))


### 📚 Documentation

* **treasury:** contratos actualizados para sincronización TUU ([a027606](https://github.com/Patricoaa/ERPGrafico/commit/a027606c4a161afba9fa8439dba8e932a7881aa6))
* **treasury:** diseño y plan de sincronización de ventas TUU ([c20235f](https://github.com/Patricoaa/ERPGrafico/commit/c20235f7c4c6009d1022f4306d302a9995f5efd6))


### ✨ Features

* **treasury:** API de ventas y sincronización TUU ([d040cd0](https://github.com/Patricoaa/ERPGrafico/commit/d040cd076e0d50be57f6f35e53c3ba06eb9b8da5))
* **treasury:** campo API key TUU en ProviderDrawer ([e83307a](https://github.com/Patricoaa/ERPGrafico/commit/e83307a40086ee677befdc4c7560232e655fe624))
* **treasury:** cliente HTTP para reportes TUU ([d0a3911](https://github.com/Patricoaa/ERPGrafico/commit/d0a3911d74572fde3d96d6bcc0acdce0a1c8ea5a))
* **treasury:** exponer código SII y tipo DTE del ERP en ventas de terminal ([e877bce](https://github.com/Patricoaa/ERPGrafico/commit/e877bce2c58df597809aa853e99a0a2b19778fcc))
* **treasury:** ficha de venta de terminal con pestañas y relaciones; listado sin resumen ni período por defecto ([71c2aed](https://github.com/Patricoaa/ERPGrafico/commit/71c2aede348344ddf4c4cc2ed8aa7a7ba85cc920))
* **treasury:** hooks y API de ventas TUU (frontend) ([e9d75f4](https://github.com/Patricoaa/ERPGrafico/commit/e9d75f467fcbb7ba6c0a0bd4ce195716ba6764e6))
* **treasury:** impedir API key TUU duplicada entre proveedores activos ([3d01744](https://github.com/Patricoaa/ERPGrafico/commit/3d01744019d5834f57775912a04d0721ad212324))
* **treasury:** modelos de sincronización de ventas TUU ([79f52dd](https://github.com/Patricoaa/ERPGrafico/commit/79f52dd59d45c701aab199cf1a38062a1711106a))
* **treasury:** normalizador que une los reportes TUU por venta ([bc2723c](https://github.com/Patricoaa/ERPGrafico/commit/bc2723c432578342e02f458a78949597e4a1b0bd))
* **treasury:** pestaña Configuración con sincronización TUU ([4264796](https://github.com/Patricoaa/ERPGrafico/commit/4264796a6aed3d47ad14f5b5d672ec7535709cd0))
* **treasury:** pestaña Ventas del terminal de cobro ([30c3b66](https://github.com/Patricoaa/ERPGrafico/commit/30c3b663e08fdd9fa264a0d2655d3e4bf1a9a95a))
* **treasury:** servicio de sincronización de ventas TUU ([d898372](https://github.com/Patricoaa/ERPGrafico/commit/d898372d804bea09c986bf849311eba23580b501))
* **treasury:** tareas Celery de sincronización TUU (despachador horario) ([4c018a5](https://github.com/Patricoaa/ERPGrafico/commit/4c018a5fab0374b9f08398074eac565efc18c4a7))


### 🐛 Bug Fixes

* **sales:** get_document_summary usa InvoicingService.invoices_of() para facturas multi-orden ([eb9ad4a](https://github.com/Patricoaa/ERPGrafico/commit/eb9ad4a0d6d758cf5ff7ff3bdc1d657a6e964997))
* **treasury:** avisos de ejecución visibles, mensajes en español y Meta.fields explícito ([49f6614](https://github.com/Patricoaa/ERPGrafico/commit/49f66147ff5c455b2981197a4c055f6085da3950))
* **treasury:** desplazamiento interno del panel de configuración del terminal de cobro ([d4d1fcd](https://github.com/Patricoaa/ERPGrafico/commit/d4d1fcd864fdc08336be3295bd509805bfdc9c4f))
* **treasury:** normalizador omite filas sin clave o fecha con advertencias ([90076cc](https://github.com/Patricoaa/ERPGrafico/commit/90076cc894ed2c3378f8dd3951e560ed8ed8c7d2))
* **treasury:** período por defecto visible en ventas del terminal, error del resumen y selector de fecha ([5ff91fe](https://github.com/Patricoaa/ERPGrafico/commit/5ff91feb7d94f53460c06125066d1211c68f24a0))
* **treasury:** reintentos idempotentes y updated_at en sincronización TUU ([ad6fdd0](https://github.com/Patricoaa/ERPGrafico/commit/ad6fdd025e93b25a1185fa3208de3ee0b6f817c6))
* **treasury:** respetar max_retries configurado y tests independientes de la fecha ([0d06711](https://github.com/Patricoaa/ERPGrafico/commit/0d06711cefa4912cf36227581ec6e58353ad25d8))
* **treasury:** robustez del sync TUU (run colgado, N+1, clave duplicada, cliente HTTP, dispatcher) ([5d23910](https://github.com/Patricoaa/ERPGrafico/commit/5d2391095cbfc01b088b5d99881719d12b4b2790))
* **treasury:** usar Banner en aviso de configuración TUU ([1601907](https://github.com/Patricoaa/ERPGrafico/commit/160190706f9819a86838c0b3d6e9c0df23d021e9))
* **treasury:** validar autosave de sincronización, estado de error y refresco de última ejecución ([7d1d552](https://github.com/Patricoaa/ERPGrafico/commit/7d1d55224e3297646d3647474a2b07a9c196cdf7))
* **treasury:** validar filtros, fallo de encolado y settings solo current ([0d67b4d](https://github.com/Patricoaa/ERPGrafico/commit/0d67b4d09e1a01303c25f898473a69ac00bad5b2))

### [0.3.111](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.110...v0.3.111) (2026-11-13)


### ✨ Features

* **orders:** kebab con acciones de la ficha en listas con HubStatus; devolver pago en tesorería y como diálogo ([55f4510](https://github.com/Patricoaa/ERPGrafico/commit/55f45103ffe15e6bd5179ac13a2a2eb267fe4039))

### [0.3.110](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.109...v0.3.110) (2026-11-13)


### ✨ Features

* **partners:** ficha de socio y distribución con secciones, detalle y PDF del resultado ([c9362b7](https://github.com/Patricoaa/ERPGrafico/commit/c9362b7b5a148c0147c7ca12292e92ed3c4dd36d))

### [0.3.109](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.108...v0.3.109) (2026-11-13)


### ✨ Features

* **ui:** unificar avisos en un Banner plano sin bordes ([69aab58](https://github.com/Patricoaa/ERPGrafico/commit/69aab58d8feb9c982e28ffb1a7d78eb02e3f46e9))

### [0.3.108](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.107...v0.3.108) (2026-11-13)


### ✨ Features

* **entity-view:** variante embebida de Collection y conteo en Section (ADR-0137) ([b643934](https://github.com/Patricoaa/ERPGrafico/commit/b643934d1960678f4ce8cd03682e06decf36155a))

### [0.3.107](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.106...v0.3.107) (2026-11-13)


### ⚙️ Refactors

* **shared:** Section reutilizable reemplaza FormSection, SummaryList y PendingChecklist (ADR-0136) ([9f1e075](https://github.com/Patricoaa/ERPGrafico/commit/9f1e0752dd9137f6a764d6a9af4dfe2a76746984))

### [0.3.106](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.105...v0.3.106) (2026-11-12)


### ✨ Features

* **partners:** absorción de retiros provisorios visible y paso de impactos en el wizard de distribución ([2c84706](https://github.com/Patricoaa/ERPGrafico/commit/2c84706c5b2a2e5af010f1293416549d3875af93))

### [0.3.105](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.104...v0.3.105) (2026-11-12)


### 💅 Styling

* **accounting:** CTAs ghost con icono en checklist de cierre ([e92e6b7](https://github.com/Patricoaa/ERPGrafico/commit/e92e6b7b357097c23d5b649e77f226c2f2a03047))

### [0.3.104](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.103...v0.3.104) (2026-11-12)


### 🐛 Bug Fixes

* **sales:** limitar el numpad de folio al checkout POS ([a6e0ec4](https://github.com/Patricoaa/ERPGrafico/commit/a6e0ec40cda823518b5fb972b6bbfdec0238080e))

### [0.3.103](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.102...v0.3.103) (2026-11-12)


### 🐛 Bug Fixes

* **partners:** corregir pago de dividendos y mejorar vista de distribuciones de utilidades ([65750d6](https://github.com/Patricoaa/ERPGrafico/commit/65750d605d015535dfd39766f93b019d01745641))

### [0.3.102](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.101...v0.3.102) (2026-11-12)


### ⚙️ Refactors

* **accounting:** una sola acción F29 en cierres ([3feb1a7](https://github.com/Patricoaa/ERPGrafico/commit/3feb1a769e30c2cf643987d1dac267cb424660d9))


### ✨ Features

* **accounting:** checklist de cierre con documentos pendientes y CTAs ([4d3697b](https://github.com/Patricoaa/ERPGrafico/commit/4d3697b59254a4f773f54f9e986dce2bdf68f10e))
* **accounting:** cierre de ejercicio unifica resultado, asiento y efectos en un paso ([b01197f](https://github.com/Patricoaa/ERPGrafico/commit/b01197fd9a34be44bf3b227f113666b89a0c8b23))
* **accounting:** el éxito del cierre de ejercicio es un paso del mismo wizard ([617ca50](https://github.com/Patricoaa/ERPGrafico/commit/617ca50d7273b2b5b55af00df939ec1f71ff9508))
* **accounting:** icono en el botón Ver balance del cierre de ejercicio ([a5fbe9f](https://github.com/Patricoaa/ERPGrafico/commit/a5fbe9f0292a4ba297bfd9cc01d246b536a8daf5))
* **partners:** distribución de utilidades con la estructura de los wizards de cierre; SummaryList compartido ([17317cb](https://github.com/Patricoaa/ERPGrafico/commit/17317cb639f12007ea27b585fbd589c783709240))
* **partners:** pago masivo de dividendos con la estructura de los wizards de cierre ([6b5c682](https://github.com/Patricoaa/ERPGrafico/commit/6b5c682eb7aec9897a56bcd6ea8a9b16a887021b))
* **tax:** derivación de fase del wizard F29 ([5a38408](https://github.com/Patricoaa/ERPGrafico/commit/5a384083e80c6ba83ea407051c4fe3455f963857))
* **tax:** facturas en borrador bloquean F29 y cierre; wizard F29 modal con acción de cierre en el footer ([8a35b6e](https://github.com/Patricoaa/ERPGrafico/commit/8a35b6efdccbf85ee3885ed811563b8d103a8f1f))
* **tax:** pendientes y tax_period_id en el estado del período contable ([8c78dfa](https://github.com/Patricoaa/ERPGrafico/commit/8c78dfa14fc9f48daf2a3da2cf4097d15ddf57cc))
* **tax:** wizard F29 unificado con fases pago y cierre ([71beb09](https://github.com/Patricoaa/ERPGrafico/commit/71beb0979fc1572e3f30e2d6ec980ed49746bca5))
* **wizards:** pasos a ancho completo, alto estable y bg de drawer; cierre de ejercicio migrado a wizard modal ([1904736](https://github.com/Patricoaa/ERPGrafico/commit/19047362ad4964af17ce9ffcde54ddc687c3abe1))


### 🐛 Bug Fixes

* **accounting:** botón Ver balance del cierre de ejercicio en variante ghost ([099dc8f](https://github.com/Patricoaa/ERPGrafico/commit/099dc8f16eb2be5fba3083a4867e401079a9b2dc))
* **accounting:** el cierre de ejercicio ejecuta el cierre y muestra la pantalla de éxito ([fcc87b7](https://github.com/Patricoaa/ERPGrafico/commit/fcc87b777f8337c98636b54f717b1d75bcb208f4))
* cierre de la revisión final del wizard F29 (permisos, doble pago, remount, CTAs, ADR) ([581cdd4](https://github.com/Patricoaa/ERPGrafico/commit/581cdd491b561750e178942c8bfe40e49926cc42))
* numpad, f29 ([ec8c0ad](https://github.com/Patricoaa/ERPGrafico/commit/ec8c0ad7efef03a15205f73a99ebd8faffd24204))
* **partners:** todas las cuentas de socio se contabilizan en subcuentas por socio, con desambiguación de homónimos (ADR-0135) ([6e2ca2d](https://github.com/Patricoaa/ERPGrafico/commit/6e2ca2d1cb4412cdbf6a1b9d1bf653130278b7a7))
* **tax:** borradores del F29 arriba y lado a lado; el contenido del wizard modal siempre hace scroll ([d77d1e0](https://github.com/Patricoaa/ERPGrafico/commit/d77d1e03fa021fa678918b08d2038eda9f350870))
* **tax:** cerrar panel al finalizar y acción F29 única en declaraciones ([00d5fbb](https://github.com/Patricoaa/ERPGrafico/commit/00d5fbb08a57c5fe81e7ea7a38870777f3b240cb))
* **tax:** CLOSED siempre es done y NaN en vat_to_pay cae en payment ([47126d8](https://github.com/Patricoaa/ERPGrafico/commit/47126d8a7d9efdb0b158929ec923a9d3d72b12cb))
* **tax:** débito y crédito lado a lado; borradores abajo en una columna a todo el ancho ([e648664](https://github.com/Patricoaa/ERPGrafico/commit/e6486641dd248065e244cf18b9c7e1ef89dfa2d3))
* **tax:** fase estable durante la carga y reinicio de estado entre aperturas del wizard F29 ([e2d715a](https://github.com/Patricoaa/ERPGrafico/commit/e2d715ad6aee3b6b2a0ae1c495a765ed1538beb2))


### 📚 Documentation

* ADR-0134 wizard F29 unificado y checklist accionable ([2467d33](https://github.com/Patricoaa/ERPGrafico/commit/2467d334523e6b2a5c07cbb524a37382e7c8f6f2))
* **adr:** fila del ADR-0135 dentro de la tabla del índice ([87ec32f](https://github.com/Patricoaa/ERPGrafico/commit/87ec32f9a982f2e6dab84cccabead06a0baa625f))
* **specs:** diseño de wizard F29 unificado y checklist de cierre accionable ([eadb71f](https://github.com/Patricoaa/ERPGrafico/commit/eadb71fbc42af5ec4bf284978420548ab152851c))


### 💅 Styling

* **partners:** input de resultado neto sin tipografía mono grande ([b9ef48a](https://github.com/Patricoaa/ERPGrafico/commit/b9ef48a49082ffe1129f0dc211bf3cea41ac0e23))

### [0.3.101](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.100...v0.3.101) (2026-11-12)


### 🧪 Testing

* **partners:** el guard de tipos falla fuerte o se omite visiblemente ([69e26c5](https://github.com/Patricoaa/ERPGrafico/commit/69e26c52792f5ffd0512d386a9d83ab74a5d9eaf))


### 📚 Documentation

* **partners:** ADR-0133 y contrato de la ficha de socio ([9f977e0](https://github.com/Patricoaa/ERPGrafico/commit/9f977e03d7dd086f367f318e64b598b00527d96c))
* **partners:** diseño y plan de la ficha de socio estilo POS ([9c3f073](https://github.com/Patricoaa/ERPGrafico/commit/9c3f07367b124a282ac109f612a18c0c1ba813f2))
* **socios:** ADR-0132 y plan por fases del módulo societario ([8f13ebf](https://github.com/Patricoaa/ERPGrafico/commit/8f13ebf8ac498bd781a83710f4a65984494f4715))


### 🐛 Bug Fixes

* **partners:** clasificar CAPITAL_RETURN y LOSS_ABSORB y blindar tipos nuevos ([b353417](https://github.com/Patricoaa/ERPGrafico/commit/b3534172cb6a39e96b4e8a93f5277caefd9e2d08))
* **partners:** marcar como client los hooks de useOnOpen y analytics (ADR-0132) ([b910d33](https://github.com/Patricoaa/ERPGrafico/commit/b910d33b75149510b309b1bc929ef8ad24814f97))
* **partners:** subtítulo de la ficha con ID fiscal y fecha de alta ([c78c49a](https://github.com/Patricoaa/ERPGrafico/commit/c78c49a53468b11489daee4a74a39b7f65590ce5))
* **partners:** URL canónica, invalidación de relaciones, acción suscribir/reducir y limpieza ([40f69df](https://github.com/Patricoaa/ERPGrafico/commit/40f69dfa855848d86a09cd7fbc6fa958d1e7cc53))
* **tax:** evitar error de prop id en Fragment al cerrar F29 y blindar BaseModal ([aa29e94](https://github.com/Patricoaa/ERPGrafico/commit/aa29e94cbd1815f74b8e65061362f59fd11e51b9))


### ✨ Features

* **partners:** acciones integradas en el contenido y el menú, KPIs neutros, dona de composición y RUT ([5cacd80](https://github.com/Patricoaa/ERPGrafico/commit/5cacd805d9558dd4206f37d9ce8feef29af49d68))
* **partners:** eliminar borrador, impacto al ejecutar y acciones de ciclo de vida en el drawer de distribuciones (ADR-0132) ([1a774f2](https://github.com/Patricoaa/ERPGrafico/commit/1a774f26ef9cae342e033493eefc43fab8e52b75))
* **partners:** endpoint partner_overview con alertas y KPIs (ADR-0133) ([e3784f8](https://github.com/Patricoaa/ERPGrafico/commit/e3784f8665a7690475fe3e04a08e327ae6be775a))
* **partners:** ficha de socio con pestañas Capital y Resultados ([bc5ea9e](https://github.com/Patricoaa/ERPGrafico/commit/bc5ea9efccfed741bfe8ce10880442138acb3529))
* **partners:** ficha en 4 pestañas, composición del patrimonio con acciones por línea y tablas con búsqueda y paginación ([646aef6](https://github.com/Patricoaa/ERPGrafico/commit/646aef64c9f544c779cf14760e242a9be03c26eb))
* **partners:** hook usePartnerOverview ([52b5d78](https://github.com/Patricoaa/ERPGrafico/commit/52b5d7847d504f6bf65572d8ac42a21bdeb0c50d))
* **partners:** paneles Resumen, Capital y Resultados de la ficha ([dd3ecdb](https://github.com/Patricoaa/ERPGrafico/commit/dd3ecdb88d0b89048c043004e6ce54224f0f22fe))
* **partners:** PartnerDrawer (contacts.partner) y host único de acciones (ADR-0132) ([39d18b8](https://github.com/Patricoaa/ERPGrafico/commit/39d18b8779034096eb7638bd8e6084e52844aa60))
* **partners:** pestaña Relaciones de la ficha del socio ([36d4d86](https://github.com/Patricoaa/ERPGrafico/commit/36d4d86e305312dc37d081a79fd9dffefdda8b77))
* **partners:** tipo documental contacts.partner y su proveedor de relaciones ([5f0fb69](https://github.com/Patricoaa/ERPGrafico/commit/5f0fb69de34f8f8e79a52462d7542db8777778fe))
* **partners:** vincular contacto con socio, acción Ver documento en el libro y renombrar PartnerActionModal (ADR-0132) ([af6e1b4](https://github.com/Patricoaa/ERPGrafico/commit/af6e1b4c23bfe9d33a908051c53b8418259c228c))


### ⚙️ Refactors

* **contacts:** eliminar initial_setup, setup_partner y promote_partner (ADR-0132) ([8297b25](https://github.com/Patricoaa/ERPGrafico/commit/8297b25400fd571f24be30f4c057d223d82da1e1))
* **partners:** hooks de feature para socios y distribuciones (ADR-0132) ([1a9bc55](https://github.com/Patricoaa/ERPGrafico/commit/1a9bc5555e4c846820a59d7d39374f76cbd3dfcb))
* **partners:** la lista solo abre ficha, añade socio y transfiere ([0682921](https://github.com/Patricoaa/ERPGrafico/commit/06829216ceaa22275323e01aaedf387ed8096d5e))
* **partners:** mover la UI de socios de settings al feature partners (ADR-0132) ([f150cbc](https://github.com/Patricoaa/ERPGrafico/commit/f150cbc28d343b35c6a22c93c22294fb2c3e4703))
* **partners:** placement de acciones y transferencia con origen ([dd8ce1f](https://github.com/Patricoaa/ERPGrafico/commit/dd8ce1f03c0caaa48c7f59cdbbd189d4c40f1a2e))
* **partners:** quitar configuración inicial, PartnerEditDrawer y modales sin uso (ADR-0132) ([11a9e98](https://github.com/Patricoaa/ERPGrafico/commit/11a9e982f2bf3aae0bb820b02ccc219999fb5866))
* **partners:** un solo nombre para la transferencia de capital ([ed219fb](https://github.com/Patricoaa/ERPGrafico/commit/ed219fb36418493919ae792e8b1617518300e9f0))
* **partners:** vistas delgadas, errores 400 estándar, Idempotency-Key y tests de N+1 (ADR-0132) ([94277a3](https://github.com/Patricoaa/ERPGrafico/commit/94277a31cdcf19f68c319caa38874852cf1d6b7e))

### [0.3.100](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.99...v0.3.100) (2026-11-11)


### 🐛 Bug Fixes

* **pos:** la sesión de POS abre como documento de panel en el drawer de ventas ([a59358a](https://github.com/Patricoaa/ERPGrafico/commit/a59358acf481d7dda287143c66bcf0434410665c))


### ✨ Features

* **pos:** apertura y cierre de sesión a pantalla completa, táctiles y con barra superior única ([9555559](https://github.com/Patricoaa/ERPGrafico/commit/9555559a535111754d92ff22f5f8ef57fed2dd2d))
* **pos:** diferencias contra la cuenta del motivo, retiro de socio con socio y cierre sin informe Z posterior ([f893c8e](https://github.com/Patricoaa/ERPGrafico/commit/f893c8ef96ebb33468262ad37df82501f8107350))

### [0.3.99](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.98...v0.3.99) (2026-11-11)


### ✨ Features

* **pos-sessions:** acción primaria siempre abre el drawer; reportes X/Z como acciones secundarias ([14810bf](https://github.com/Patricoaa/ERPGrafico/commit/14810bf1777d71414ce44b9ab5d3fde54dc639fa))
* **pos-sessions:** permitir cierre de sesión desde clientview y desde drawer ([d7e005b](https://github.com/Patricoaa/ERPGrafico/commit/d7e005b1fd8c98a44fd425b8987dc710a9beb02e))
* **pos:** ficha de sesión con cobrado/por cobrar, arqueo con motivo y actividad por venta ([9e01964](https://github.com/Patricoaa/ERPGrafico/commit/9e019645d6bc7ccc4e10d4b7b68e45bfed1d27f0))

### [0.3.98](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.97...v0.3.98) (2026-11-11)


### ✨ Features

* **pos:** informe X/Z de la sesión en tiempo real vía Entity Bus (ADR-0126) ([cee92cd](https://github.com/Patricoaa/ERPGrafico/commit/cee92cdd13d2aec570f03d77226d77a3c911619b))
* **pos:** suscripción del cajero al informe Z y cierre contra el esperado visto (ADR-0126) ([6ceb9dc](https://github.com/Patricoaa/ERPGrafico/commit/6ceb9dc4b174f42ba180bfea8fe701fee0c9a431))
* **treasury:** paginación y full-height en tab Tesorería; sin badge en tab Ventas ([d1b6b0a](https://github.com/Patricoaa/ERPGrafico/commit/d1b6b0a24f6057e0da45b47b5bef09cb2bb09edd))

### [0.3.97](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.96...v0.3.97) (2026-11-11)


### ✨ Features

* **pos:** ficha de la sesión POS por pestañas, bloqueo de configuración con sesión abierta ([90f4943](https://github.com/Patricoaa/ERPGrafico/commit/90f4943e22dfa0ee74e08fb53f1bfb45e77c6860))


### 💅 Styling

* **treasury:** limpia imports de los tests de operador POS para bajar el ratchet de Ruff ([241abda](https://github.com/Patricoaa/ERPGrafico/commit/241abda0e50df5f0ca2b9f70c28f5a0dce41f99f))
* **treasury:** ordena los imports de pos_lock para no subir el ratchet de Ruff ([7373dad](https://github.com/Patricoaa/ERPGrafico/commit/7373dadfb531977241dcecf277d83e5e22717230))

### [0.3.96](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.95...v0.3.96) (2026-11-10)


### ✨ Features

* **pos:** el retiro de socio y el cierre desde la lista de sesiones piden operador ([e924c01](https://github.com/Patricoaa/ERPGrafico/commit/e924c010b8adbabd9f8b178063e2c81e6edec6d8)), closes [#243](https://github.com/Patricoaa/ERPGrafico/issues/243)

### [0.3.95](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.94...v0.3.95) (2026-11-10)


### ✨ Features

* **pos:** el modo de caja es del dispositivo, no de la sesión; el panel de ventas lista todas las ventas ([e9e4795](https://github.com/Patricoaa/ERPGrafico/commit/e9e4795abae2c929f1dc4f1b9d12e730bf6ef653))

### [0.3.94](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.93...v0.3.94) (2026-11-10)


### 🐛 Bug Fixes

* **pos:** blobatar del operador, menú dinámico y asistente de movimiento de fondos ([f02cdc5](https://github.com/Patricoaa/ERPGrafico/commit/f02cdc5a1c3fdc6c639fdbb078da6607e29f0765))
* **pos:** el blobatar del operador no rompe si falta username ([c94b29f](https://github.com/Patricoaa/ERPGrafico/commit/c94b29f8f81e3d2d91fb7ce2127423ec4f4fddc2))
* **pos:** quitar el chip de operador; el menú solo indica caja multiusuario ([287608a](https://github.com/Patricoaa/ERPGrafico/commit/287608acec2df3c6814a77c7c203ef7cbbd97939))

### [0.3.93](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.92...v0.3.93) (2026-11-10)


### 🐛 Bug Fixes

* **pos:** marcar como cliente los módulos de contexto y hooks del operador ([12c6422](https://github.com/Patricoaa/ERPGrafico/commit/12c642206c7d62c94974f31a0a21df5ca576f1d9))

### [0.3.92](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.91...v0.3.92) (2026-11-10)


### ✨ Features

* **pos:** cierre y movimientos de caja atribuidos al operador ([9382cfd](https://github.com/Patricoaa/ERPGrafico/commit/9382cfdc231b8f56ea50582c47ed0f206ec4ae1a))
* **pos:** ediciones de documentos desde el panel POS exigen y registran operador ([1d97f08](https://github.com/Patricoaa/ERPGrafico/commit/1d97f08c427cd9331694c4a7d62a4cb211433ad6))
* **pos:** elegir modo de caja al abrir la sesión ([7998378](https://github.com/Patricoaa/ERPGrafico/commit/7998378272879b303cef752679bb0d153d76b326))
* **pos:** endpoints para listar e identificar operadores ([fd879db](https://github.com/Patricoaa/ERPGrafico/commit/fd879db301a35ab983bd5087fffb4c8410947604))
* **pos:** mecanismo de operador en el frontend (selector, pase y reintento ante 403) ([abddf4e](https://github.com/Patricoaa/ERPGrafico/commit/abddf4e4274dff0a976ee7a2d838bfb3fbc0dc52))
* **pos:** modo de sesión SINGLE/MULTI ([4fbde33](https://github.com/Patricoaa/ERPGrafico/commit/4fbde33097b595075787064078d89c01cc4b8fa9))
* **pos:** pase de operador y resolución del actor ([046cccc](https://github.com/Patricoaa/ERPGrafico/commit/046ccccf6a1cd20477cd3f436856441af52feed6))
* **pos:** seguimiento por paso y borradores atribuidos al operador ([130df78](https://github.com/Patricoaa/ERPGrafico/commit/130df78003e912adc0680ebd11b2436a91c30da2))
* **pos:** transacciones del POS conectadas al operador y seguimiento en la orden ([37071b9](https://github.com/Patricoaa/ERPGrafico/commit/37071b93661f56b64e284bf83aee7698fae8106a))
* **pos:** venta atribuida al operador y seguimiento heredado a la orden ([6c9658c](https://github.com/Patricoaa/ERPGrafico/commit/6c9658c76719ca13aa3ed729fd63dc470efd1e19))


### 📚 Documentation

* **pos:** ADR-0125 y contratos del modo multiusuario ([cd15cb3](https://github.com/Patricoaa/ERPGrafico/commit/cd15cb38cc747d07d313c05be8b5913908e3ef48))
* **pos:** diseño y plan del modo multiusuario con operador identificado ([1ede6c2](https://github.com/Patricoaa/ERPGrafico/commit/1ede6c20f2316b6ec07ebb0ba4cd37fcad2c7d08))


### 🐛 Bug Fixes

* **pos:** el seguimiento no rompe escrituras confirmadas ni adopta filas de otra sesión ([7ad7393](https://github.com/Patricoaa/ERPGrafico/commit/7ad73933ca5a33e33bc962d043f286a265c9a3bf))
* **pos:** heartbeat por WebSocket con operador, bloqueo vencido no se revive, desafío del cobro y seguimiento en SINGLE ([452679e](https://github.com/Patricoaa/ERPGrafico/commit/452679e0de6ac2d31097f8edfbf2cf579f9d40d8))
* **pos:** registrar la edición de documentos con la orden ligada y limpiar lint ([6698573](https://github.com/Patricoaa/ERPGrafico/commit/6698573b70324650d5024c1b7f67d50b1238e06f))

### [0.3.91](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.90...v0.3.91) (2026-11-10)


### ✨ Features

* **pos:** navegación del panel de ventas y fixes de POS/filtros ([#235](https://github.com/Patricoaa/ERPGrafico/issues/235)) ([6ecf7b9](https://github.com/Patricoaa/ERPGrafico/commit/6ecf7b9dbd19bf0c5133424d76a746245a733e65)), closes [#223](https://github.com/Patricoaa/ERPGrafico/issues/223) [#224](https://github.com/Patricoaa/ERPGrafico/issues/224) [#225](https://github.com/Patricoaa/ERPGrafico/issues/225) [#226](https://github.com/Patricoaa/ERPGrafico/issues/226) [#227](https://github.com/Patricoaa/ERPGrafico/issues/227) [#229](https://github.com/Patricoaa/ERPGrafico/issues/229) [#228](https://github.com/Patricoaa/ERPGrafico/issues/228)

### [0.3.90](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.89...v0.3.90) (2026-11-10)


### 🐛 Bug Fixes

* **pos:** solo quien abrió la sesión de POS o un superusuario puede cerrarla ([#233](https://github.com/Patricoaa/ERPGrafico/issues/233)) ([#236](https://github.com/Patricoaa/ERPGrafico/issues/236)) ([d0f2e86](https://github.com/Patricoaa/ERPGrafico/commit/d0f2e8671440f4b675f6ac183a7d56e89deaea10))

### [0.3.89](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.88...v0.3.89) (2026-11-10)


### 🐛 Bug Fixes

* **pos:** monto 0 en el numpad asigna el total como crédito ([#231](https://github.com/Patricoaa/ERPGrafico/issues/231)) ([#234](https://github.com/Patricoaa/ERPGrafico/issues/234)) ([7dae7ba](https://github.com/Patricoaa/ERPGrafico/commit/7dae7ba05ae40156849151451a575d9f5ba3ef8f))

### [0.3.88](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.87...v0.3.88) (2026-11-09)


### 🐛 Bug Fixes

* DocumentLifecycle ocupa todo el ancho disponible ([1dcb634](https://github.com/Patricoaa/ERPGrafico/commit/1dcb634efe7ad18fd3f88ea4753346141b76b23c))

### [0.3.87](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.86...v0.3.87) (2026-11-09)


### ⚙️ Refactors

* mejorar UX del ciclo de documento ([730feed](https://github.com/Patricoaa/ERPGrafico/commit/730feeddf702a6527e3d71d5077d52012da899d3))

### [0.3.86](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.85...v0.3.86) (2026-11-09)


### ⚙️ Refactors

* agregar cursor-pointer a botones del header de relaciones ([3ea7728](https://github.com/Patricoaa/ERPGrafico/commit/3ea77288d62461f8c61c74b524fe9423a1106380))

### [0.3.85](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.84...v0.3.85) (2026-11-09)


### ⚙️ Refactors

* **related-documents:** mejorar estructura y conteo de relaciones ([9a925d4](https://github.com/Patricoaa/ERPGrafico/commit/9a925d46332bca4e525067a10ecc09e93b979fc1))

### [0.3.84](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.83...v0.3.84) (2026-11-09)


### ✨ Features

* **treasury:** ficha documental de sesión POS + relaciones documentales POS ([aaff265](https://github.com/Patricoaa/ERPGrafico/commit/aaff265a60300415e8b224d0decb8560b7406ec9))

### [0.3.83](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.82...v0.3.83) (2026-11-09)


### 🐛 Bug Fixes

* audit log ([2335ef3](https://github.com/Patricoaa/ERPGrafico/commit/2335ef37e4a399cc95d6dd9068d13fbd33d56c82))
* **sales:** fuerza asDialog en DeliveryModal para evitar PersistentPanel ([a54c015](https://github.com/Patricoaa/ERPGrafico/commit/a54c01525e29de0b2ff799b5c44939ea64d5a5bc))

### [0.3.82](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.81...v0.3.82) (2026-11-09)


### ⚙️ Refactors

* **sales:** convierte DeliveryDrawer en DeliveryModal (BaseModal) ([ac03f91](https://github.com/Patricoaa/ERPGrafico/commit/ac03f91916a919ff2950e2d24bccceebb9bb6010))

### [0.3.81](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.80...v0.3.81) (2026-11-08)


### 🐛 Bug Fixes

* **lint:** regla fsd/no-cross-feature-internals corrige Invariante [#3](https://github.com/Patricoaa/ERPGrafico/issues/3) en .tsx (Fixes [#176](https://github.com/Patricoaa/ERPGrafico/issues/176)) ([#221](https://github.com/Patricoaa/ERPGrafico/issues/221)) ([324ee91](https://github.com/Patricoaa/ERPGrafico/commit/324ee911b360d97612603b5024a9fe791a478dc2))

### [0.3.80](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.79...v0.3.80) (2026-11-08)


### ⚙️ Refactors

* **contabilidad:** unifica JournalEntryDrawer y convierte MappingConfig en modal ([8d50dab](https://github.com/Patricoaa/ERPGrafico/commit/8d50dab6a0708b99f93c0a499531261318af27bc))


### ✨ Features

* **selectores:** crea productos desde ProductSelector en compras y BOM ([924fe94](https://github.com/Patricoaa/ERPGrafico/commit/924fe944b922361bb563462cdf6a6d87257de538))

### [0.3.79](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.78...v0.3.79) (2026-11-07)


### ✨ Features

* **selectors:** introduce SelectorItem y centraliza botón de creación en SearchablePopover ([19788f1](https://github.com/Patricoaa/ERPGrafico/commit/19788f1e3746c827ed8ce84be9fb72f86c11028e))
* **selectors:** unifica sistema notched — FieldLegend, variante inline y gaps de props ([8194940](https://github.com/Patricoaa/ERPGrafico/commit/8194940597922f3b9ffb0c1856ff39d8bb2cb391))


### ⚙️ Refactors

* **drawers:** estandariza contrato de drawer en todos los módulos ([56e1891](https://github.com/Patricoaa/ERPGrafico/commit/56e1891d3f183c95c99b703f2a43465cdd1e8a5e))
* **inventory:** migra stockReportFilters a selectores inline registrados ([93e49e0](https://github.com/Patricoaa/ERPGrafico/commit/93e49e0fd2cb276fa4c14d57fc7311949604acbd))

### [0.3.78](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.77...v0.3.78) (2026-11-07)


### 🧪 Testing

* **e2e:** actualiza el inicio de sesión de las pruebas ([176b985](https://github.com/Patricoaa/ERPGrafico/commit/176b98535b24b543d7c3cbe9f073b680d359ca72))

### [0.3.77](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.75...v0.3.77) (2026-11-07)


### ✨ Features

* **socios:** protecciones del pago de dividendos (ADR-0119) ([0c088ce](https://github.com/Patricoaa/ERPGrafico/commit/0c088cebd573e0e8223da766f25daea0fec089e3))
* **tesoreria:** bloquea la edición de créditos después del desembolso ([d757a85](https://github.com/Patricoaa/ERPGrafico/commit/d757a8510a9bf132989448f7c38c1ada25be90c3))


### 🐛 Bug Fixes

* **ci:** evita que dos releases simultáneos dejen un tag huérfano ([35fe418](https://github.com/Patricoaa/ERPGrafico/commit/35fe4189b1830c3307bc9bf58c519521672ab739))
* **contabilidad:** saldos materializados en inventario y validación de fondos ([6e82e4b](https://github.com/Patricoaa/ERPGrafico/commit/6e82e4bd464ac87c3b9121f17ce8bbf3c832fd26))
* **frontend:** deja en verde los tests del pipeline ([d297770](https://github.com/Patricoaa/ERPGrafico/commit/d29777016f17cadf646443fd7e665269dc427fa5))
* **frontend:** useAutoSaveForm no programa temporizadores tras desmontar ([14523fd](https://github.com/Patricoaa/ERPGrafico/commit/14523fd534c3ade7fd4d5f9cbba0ade26b79eb0e))
* **socios:** repara el pago masivo de dividendos ([44df46a](https://github.com/Patricoaa/ERPGrafico/commit/44df46a906dfc6af29b4518182953577515ac23b))

### [0.3.75](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.74...v0.3.75) (2026-11-07)


### 📚 Documentation

* **gobernanza:** Zero N+1 por comportamiento y gate de CI (ADR-0118) ([aa155d6](https://github.com/Patricoaa/ERPGrafico/commit/aa155d6697fc24848b78b6c9328468595058daaf)), closes [#209](https://github.com/Patricoaa/ERPGrafico/issues/209)

### [0.3.74](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.73...v0.3.74) (2026-11-06)


### ✨ Features

* **lint:** reglas de fechas (no-date-only-ctor, no-adhoc-date-format) y remediación ([4243496](https://github.com/Patricoaa/ERPGrafico/commit/424349678fec48b16db317bd1541d35e7eb74f54))


### 🐛 Bug Fixes

* **rendimiento:** elimina N+1 en el listado de órdenes de compra ([ac659bb](https://github.com/Patricoaa/ERPGrafico/commit/ac659bbd6ffe53ea9596a2d24c4fa585e78a1287))
* **rendimiento:** elimina N+1 en listados de tareas y órdenes de venta ([cfd4835](https://github.com/Patricoaa/ERPGrafico/commit/cfd4835df595101d045523933f87f71aa857cb94))
* **rendimiento:** reduce joins del listado de productos ([09f759e](https://github.com/Patricoaa/ERPGrafico/commit/09f759e00befd46cce1da849d3dee8ef0f4d0fbb))
* **rendimiento:** reutiliza serializers anidados en órdenes de venta ([07aceaf](https://github.com/Patricoaa/ERPGrafico/commit/07aceafe6b9563f5bb08064f57b4367ffc54c3d3))

### [0.3.73](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.72...v0.3.73) (2026-11-06)


### ✨ Features

* **relaciones:** detalle de cuota y líneas de cartola en el tab de relaciones ([f291376](https://github.com/Patricoaa/ERPGrafico/commit/f2913764d9eae03380bc6acb2fdd510b0b5af97b))

### [0.3.72](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.71...v0.3.72) (2026-11-06)


### 🐛 Bug Fixes

* **treasury:** sincroniza campos de diferencia en historial de conciliación ([30dc41c](https://github.com/Patricoaa/ERPGrafico/commit/30dc41c662385502c61bde96cace4573eec1acc8))


### 💅 Styling

* **bancos:** ajusta tamaños de StatCard y botones de cuotas ([e62526d](https://github.com/Patricoaa/ERPGrafico/commit/e62526dd602f9784dc26c02282f1e2df70558973))

### [0.3.71](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.70...v0.3.71) (2026-11-06)


### 🐛 Bug Fixes

* dashboard de bancos ([5edce71](https://github.com/Patricoaa/ERPGrafico/commit/5edce71eba53827303022b2250c16e47a2ff562c))


### ✨ Features

* **bancos:** relaciones de productos bancarios y drawer de crédito ([c5fc35f](https://github.com/Patricoaa/ERPGrafico/commit/c5fc35f0e6110f4bd5752d72524c587f288add68))

### [0.3.70](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.69...v0.3.70) (2026-11-06)


### ⚙️ Refactors

* **reconciliacion:** patrón canónico DrawerLayout+leftRailRaw en modal de importación ([4ec8d92](https://github.com/Patricoaa/ERPGrafico/commit/4ec8d922e2e3f843f1d5207310f428f4ded9e775))


### 🐛 Bug Fixes

* **reconciliacion:** currentStep 1-based en WizardStepsSidebar + borrar línea verde ([e3d92b4](https://github.com/Patricoaa/ERPGrafico/commit/e3d92b43364fc9572e20a8ab37f89a53650f4b53))
* **reconciliacion:** idempotency key en match_group + UX de la mesa ([f3b378a](https://github.com/Patricoaa/ERPGrafico/commit/f3b378a25f641affbff6dbd11420381167719e1f))
* **reconciliacion:** mejorar check duplicado de cartola y mensaje de error ([c1c97f1](https://github.com/Patricoaa/ERPGrafico/commit/c1c97f1bb141d38344ad18d57c7aed8ea9fae6b6))
* **reconciliacion:** modal 2xl + sidebar con DrawerResizableRail canónico ([e78f10f](https://github.com/Patricoaa/ERPGrafico/commit/e78f10f5218d88cf2a15b38117cc64853f9b78f0))


### ✨ Features

* **reconciliacion:** diferencia en grupo, ajustes contables y progreso ([daf80d0](https://github.com/Patricoaa/ERPGrafico/commit/daf80d0d35577c956ce4f8a94c0a33d6286cf5ab))
* **reconciliacion:** icono en drawer, delete deshabilitado y tab conciliados reactivo ([e440d00](https://github.com/Patricoaa/ERPGrafico/commit/e440d00682beb7f76aa48c33dd43ee4d2c02611a))
* **reconciliacion:** sidebar colapsable + modal flotante sin pestaña ([ec5fe00](https://github.com/Patricoaa/ERPGrafico/commit/ec5fe006508a7eda64e72e853d0ed3ec438226d7))
* **reconciliacion:** wizard con sidebar + selección período + botón revertir conciliación ([5822a2e](https://github.com/Patricoaa/ERPGrafico/commit/5822a2e391736a2526cb8aebe2b0e37b35482de8))

### [0.3.69](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.68...v0.3.69) (2026-11-05)


### 🐛 Bug Fixes

* mensaje de RUT duplicado, conciliación agrupada y acciones por fila ([#207](https://github.com/Patricoaa/ERPGrafico/issues/207)) ([0ac336e](https://github.com/Patricoaa/ERPGrafico/commit/0ac336e8742b303f94da8eaa3d4cfb8907b5dd4b))

### [0.3.68](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.67...v0.3.68) (2026-11-05)


### ✨ Features

* comentarios transversales — seguimiento tras PR [#204](https://github.com/Patricoaa/ERPGrafico/issues/204) (RBAC, auditoría, OC borrador) ([#208](https://github.com/Patricoaa/ERPGrafico/issues/208)) ([e9c9590](https://github.com/Patricoaa/ERPGrafico/commit/e9c95901789e9e2d9f64b3ed836f2f8225df5c90))

### [0.3.67](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.66...v0.3.67) (2026-11-05)

### [0.3.66](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.65...v0.3.66) (2026-11-05)

### [0.3.65](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.64...v0.3.65) (2026-11-02)


### ✨ Features

* comentarios transversales con hilos, menciones y adjuntos (ADR-0111) ([#204](https://github.com/Patricoaa/ERPGrafico/issues/204)) ([ebcc131](https://github.com/Patricoaa/ERPGrafico/commit/ebcc131d84705f2211427239c71f76744759d214))

### [0.3.64](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.63...v0.3.64) (2026-11-02)


### ⚙️ Refactors

* **frontend:** replace LabeledCheckboxGroup with FormSelectionGroup ([9c79d59](https://github.com/Patricoaa/ERPGrafico/commit/9c79d59aad48bb6e49cd7e01a50b4a9db7e74719))

### [0.3.63](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.62...v0.3.63) (2026-11-02)


### ✨ Features

* add ApprovalRequestBanner component for handling approval workflows ([37ba085](https://github.com/Patricoaa/ERPGrafico/commit/37ba085d99f892d95a2429f0150df6fb93dca417))
* **billing:** idempotency + draft protection + snapshot hash in request_credit_approval ([46ed859](https://github.com/Patricoaa/ERPGrafico/commit/46ed859072b909cc4c9236234b2dfaf36eac03d1))
* **pos:** protect DraftCart from deletion when has_pending_approval ([a6e3f60](https://github.com/Patricoaa/ERPGrafico/commit/a6e3f60547fe9fcd195524a750f484a1879d38a1))
* **treasury:** implement external reason handling for POS sessions ([3ee2a18](https://github.com/Patricoaa/ERPGrafico/commit/3ee2a18e5f59604867b10a2fde80a172b62ba3c6))


### 🐛 Bug Fixes

* **billing:** atomic anti-replay, snapshot hash check, clear pending flag on done/reject ([6ab3fe8](https://github.com/Patricoaa/ERPGrafico/commit/6ab3fe8fa86f5a95459dbd3cade863b5f1652276))
* **frontend:** generate secure UUIDs over HTTP ([1f765e5](https://github.com/Patricoaa/ERPGrafico/commit/1f765e573a09ea23305e73b17e3a918793b908a0))
* **pos:** fix-pass — cross-session lock, wizard_state autosave, 409 destroy, stale flag cleanup ([15ee214](https://github.com/Patricoaa/ERPGrafico/commit/15ee2148455910d5e6f722aeaa3a1119db943d52))
* **purchasing:** send idempotency key on partial receipts ([eb9a2e4](https://github.com/Patricoaa/ERPGrafico/commit/eb9a2e4b5c6cd272d306237c51912524583768cc))

### [0.3.62](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.61...v0.3.62) (2026-11-01)

### [0.3.61](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.60...v0.3.61) (2026-11-01)


### 🐛 Bug Fixes

* **workflow:** secure and align approval decisions ([a251d39](https://github.com/Patricoaa/ERPGrafico/commit/a251d3976ce88551d6bb1d5b1f76bd2ce68404a0))

### [0.3.60](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.59...v0.3.60) (2026-11-01)


### 🐛 Bug Fixes

* **auth:** handle group objects in user UI ([b4dfa87](https://github.com/Patricoaa/ERPGrafico/commit/b4dfa87035dc87c1d5e5a1fcf91119fe439bbee6))

### [0.3.59](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.58...v0.3.59) (2026-11-01)


### ✨ Features

* **workflow:** implement RBAC Phase 3 tasks and approvals ([aa81662](https://github.com/Patricoaa/ERPGrafico/commit/aa816626100686b78f893a8017daef0a84a88549))

### [0.3.58](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.57...v0.3.58) (2026-11-01)


### ✨ Features

* **users:** redesign UserDrawer — full-screen, roles/teams tabs, module-grouped bundles ([618993a](https://github.com/Patricoaa/ERPGrafico/commit/618993a55d0c8ca6b06080ba08418f9c7f3aeb4f))

### [0.3.57](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.56...v0.3.57) (2026-10-31)


### ✨ Features

* **workflow:** enforce ApprovalPolicy in complete_task ([dfc0fd4](https://github.com/Patricoaa/ERPGrafico/commit/dfc0fd45458196f94ea3e732639bc175d11b6ddf))

### [0.3.56](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.55...v0.3.56) (2026-10-31)


### ⚙️ Refactors

* **rbac:** migrate hasPermission→can(), PermissionGuard→Can, rm usePermission ([db60ca7](https://github.com/Patricoaa/ERPGrafico/commit/db60ca7d78118f3a72072b359f900bf7592e86d9))
* **workflow:** migrate candidate_group JSON→Task.assigned_group FK, fix notify_group_assignment ([82c081e](https://github.com/Patricoaa/ERPGrafico/commit/82c081e4a86b59be55f165c779f02db24150d7e7))


### ✨ Features

* **workflow:** ApprovalPoliciesView settings panel + /settings/workflow/policies route ([b905be4](https://github.com/Patricoaa/ERPGrafico/commit/b905be415fe9b897b543c0896f63ddd76d73461d))
* **workflow:** ApprovalPolicy ViewSet + API endpoint /api/workflow/approval-policies/ ([d9b1b00](https://github.com/Patricoaa/ERPGrafico/commit/d9b1b0001e74842b7ea39b9904763da4b8887555))
* **workflow:** migrate TaskAssignmentRule.assigned_group CharField→FK ([78a7605](https://github.com/Patricoaa/ERPGrafico/commit/78a76055535a5a88da9419e06fcc959c500e005f))
* **workflow:** Task.required_permission, ApprovalPolicy model, SoD warn-only in complete_task ([ba863d6](https://github.com/Patricoaa/ERPGrafico/commit/ba863d6767860bfc5f8f2b70cb245ee5bea10ea3))


### 🐛 Bug Fixes

* **workflow:** review fixes — data migration, SoD guard, delete confirmation ([79bbd63](https://github.com/Patricoaa/ERPGrafico/commit/79bbd63458681cb52dca1fa341e5da8f175c9e2c))

### [0.3.55](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.54...v0.3.55) (2026-10-31)


### ✨ Features

* **rbac:** expose group kind in UserSerializer, sod_warnings in user response, kind on group create ([d332fd8](https://github.com/Patricoaa/ERPGrafico/commit/d332fd8b1c5e55b43e1826d8b1da8fd2b0f6f2d5))
* **rbac:** module route guards, 403 page, forbidden interceptor ([1fb4a7c](https://github.com/Patricoaa/ERPGrafico/commit/1fb4a7c7e3205ed9b1463dffa3ce3822f7d3fe88))
* **rbac:** RBAC types, hooks, can() + Can component ([0e37bc1](https://github.com/Patricoaa/ERPGrafico/commit/0e37bc18e4908ab5bc33907bcd0a940a844e1c7b))
* **rbac:** role composition editor — bundle matrix, SoD display, no-escalation ([9b3a6d0](https://github.com/Patricoaa/ERPGrafico/commit/9b3a6d091d23a3279c3be28f2e3ca449d35b181d))


### 📚 Documentation

* **rbac:** update ADR-0104 with Phase 2 frontend decisions ([6ed451c](https://github.com/Patricoaa/ERPGrafico/commit/6ed451c9e83c79760a7627f72bb57fdcd8f491ab))

### [0.3.54](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.53...v0.3.54) (2026-10-31)


### ✨ Features

* **rbac:** Phase 1 — action permissions, bundles, roles, no-escalation, SoD ([#202](https://github.com/Patricoaa/ERPGrafico/issues/202)) ([0eb653f](https://github.com/Patricoaa/ERPGrafico/commit/0eb653fb86f2e407c70e90e81ea0eb85806499e2))

### [0.3.53](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.52...v0.3.53) (2026-10-31)


### 🐛 Bug Fixes

* **profile:** improve button styling in ProfileSettingsSidebar component ([49fe676](https://github.com/Patricoaa/ERPGrafico/commit/49fe676e44036c771a9900b3b5a3db2ac5effaed))
* **profile:** update text and layout in PartnerProfileTab and ProfileView components ([74921fa](https://github.com/Patricoaa/ERPGrafico/commit/74921faf56a6ad59093c29ed38250a70012c26c2))

### [0.3.52](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.51...v0.3.52) (2026-10-31)


### ✨ Features

* **profile:** open user settings as modal overlay ([85f123e](https://github.com/Patricoaa/ERPGrafico/commit/85f123e36763ac840b36918c5fdc33c4545710f6))

### [0.3.51](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.50...v0.3.51) (2026-10-30)


### 🐛 Bug Fixes

* **tests:** resolve failing test suites in backend and frontend ([38afeb8](https://github.com/Patricoaa/ERPGrafico/commit/38afeb85a39fe38ef6ee928cb161aa58cd5b6de1))

### [0.3.50](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.49...v0.3.50) (2026-10-30)


### 🐛 Bug Fixes

* **production:** clarify work order wizard transitions ([b5484c0](https://github.com/Patricoaa/ERPGrafico/commit/b5484c071b0a6bc1e906ac0eb504ace64535f0ec))

### [0.3.49](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.48...v0.3.49) (2026-10-30)


### 🐛 Bug Fixes

* **inventory:** avoid duplicate create prompts ([af8b032](https://github.com/Patricoaa/ERPGrafico/commit/af8b03276ca38e329fa6e4c37118a55f03f41d4f))

### [0.3.48](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.47...v0.3.48) (2026-10-30)


### ✨ Features

* **inventory:** continue product setup after creation ([4902ca4](https://github.com/Patricoaa/ERPGrafico/commit/4902ca4a43641d4fa3db3b6d3b034a768d60d83a))

### [0.3.47](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.46...v0.3.47) (2026-10-30)


### ✨ Features

* **shared:** implement DrawerResizableRail for drawer sidebars with drag and hover UI feedback ([ab8795d](https://github.com/Patricoaa/ERPGrafico/commit/ab8795d3b8f216095f53b6af02445cbdfadc4285))

### [0.3.46](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.45...v0.3.46) (2026-10-30)


### ✨ Features

* **inventory:** enhance ProductInventoryTab for service handling and update logistics checks ([2cd84bc](https://github.com/Patricoaa/ERPGrafico/commit/2cd84bcbb37b8a4c351d41e53f9bd94484f6408d))

### [0.3.45](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.44...v0.3.45) (2026-10-30)


### ✨ Features

* **input:** implement notched field legends with opaque backing and layering adjustments ([a2b3cbb](https://github.com/Patricoaa/ERPGrafico/commit/a2b3cbb94780790ef1072da32987ee9a140d0089))

### [0.3.44](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.43...v0.3.44) (2026-10-30)


### ⚙️ Refactors

* **shared, inventory, production, sales, users:** standardize color and class properties in various components ([845ae44](https://github.com/Patricoaa/ERPGrafico/commit/845ae444fcbacaf8d95c7c85fa2b07cf19396398))

### [0.3.43](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.42...v0.3.43) (2026-10-30)


### ✨ Features

* **purchasing:** PurchaseCheckoutWizard DrawerLayout with top tabs and collapsible sidebar ([e343e04](https://github.com/Patricoaa/ERPGrafico/commit/e343e049c33603b8277dee4ea9efc06e16ee430b))
* **shared:** ADR-0104 — LabeledSwitch transparent container presets and colored rings ([ff24531](https://github.com/Patricoaa/ERPGrafico/commit/ff245319a0d46e1d0a7aac085ac1fad18c5ab903))


### ⚙️ Refactors

* **inventory:** adopt LabeledSwitch color preset in ProductManufacturingTab ([1baf98c](https://github.com/Patricoaa/ERPGrafico/commit/1baf98cbf22618be91bf6007ce3bd1e90ee6c8d9))


### 🐛 Bug Fixes

* **shared:** correct info preset border color in LabeledSwitch ([d6cdef5](https://github.com/Patricoaa/ERPGrafico/commit/d6cdef5b920c8c1a6786d5a582307c9780902b6e))

### [0.3.42](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.41...v0.3.42) (2026-10-30)


### 🐛 Bug Fixes

* **registry:** [#178](https://github.com/Patricoaa/ERPGrafico/issues/178) — corregir 6 listUrl rotas en searchableEntityRoutes + backend ([3fec6f4](https://github.com/Patricoaa/ERPGrafico/commit/3fec6f493a6fb62e67dc63a778ed2f00e2db211f))

### [0.3.41](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.40...v0.3.41) (2026-10-30)


### 🐛 Bug Fixes

* **shared:** hide force-mounted drawer tabs when inactive ([373751b](https://github.com/Patricoaa/ERPGrafico/commit/373751b631a56817a7ded5ef863c85f8796654d9))

### [0.3.40](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.39...v0.3.40) (2026-10-30)


### 🐛 Bug Fixes

* **selectors:** guard formatEntityDisplay against null records ([4725afe](https://github.com/Patricoaa/ERPGrafico/commit/4725afe7c96ca5b08c6cff0708c84f71e712ba80))

### [0.3.39](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.38...v0.3.39) (2026-10-30)


### 🐛 Bug Fixes

* **hr,tax:** add HistoricalRecords to Absence and call check_closed directly from client ([fb53d89](https://github.com/Patricoaa/ERPGrafico/commit/fb53d8913a13907ee5c448bf6dcf9c1f4c8eee87))

### [0.3.38](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.37...v0.3.38) (2026-10-30)


### 🐛 Bug Fixes

* **hr:** add AuditHistoryMixin to AbsenceViewSet + drawer form reset on save ([d087c76](https://github.com/Patricoaa/ERPGrafico/commit/d087c76cc6836b25afc1815dcd0f61fae8996888))

### [0.3.37](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.36...v0.3.37) (2026-10-30)


### ✨ Features

* **shared:** implement DrawerLayout with top tabs, rails below, and bg-card consistency ([d5c7a55](https://github.com/Patricoaa/ERPGrafico/commit/d5c7a55dd85d0869f28d799d9eb000337746dc19))

### [0.3.36](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.35...v0.3.36) (2026-10-29)


### ✨ Features

* **drawer:** migrar ActivitySidebar a CollapsibleSection y agregar riel colapsable a drawers ([e5afb87](https://github.com/Patricoaa/ERPGrafico/commit/e5afb87fc064032c3a7f79e1edbab91d8bd559a4))

### [0.3.35](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.34...v0.3.35) (2026-10-29)


### ✨ Features

* **rbac:** sincronizar permisos registrados en post_migrate (aditivo) ([35519b6](https://github.com/Patricoaa/ERPGrafico/commit/35519b627b6bdfa4e0fedcce36d275d07a84e1b9))


### 🐛 Bug Fixes

* **core:** /auth/me solo permite editar el tema (cierra escalada de rol) ([eac4df5](https://github.com/Patricoaa/ERPGrafico/commit/eac4df5742d0c4be00fe7932b9606adaadb5a0f1))
* **core:** eliminar el endpoint genérico de acciones documentales (sin control de permisos) ([ee43d14](https://github.com/Patricoaa/ERPGrafico/commit/ee43d1404ac4501785a9a95e1fd1f7a17e348476))
* **core:** roles exigen permisos auth.*_group; roles del sistema inmutables; sin N+1 en user_count ([9eaca33](https://github.com/Patricoaa/ERPGrafico/commit/9eaca33afbc5528ac2e65d73ca22adc4365f9bb6))
* **core:** sin sesión solo se exponen nombre y logo de la empresa ([ea58306](https://github.com/Patricoaa/ERPGrafico/commit/ea58306eb892529e9cbfb32cdf8d6ee7295bb4c5))
* **rbac:** exigir permisos en reportes, bitácora, parámetros RRHH y dashboard de tesorería ([515d245](https://github.com/Patricoaa/ERPGrafico/commit/515d245c9764ebf2534e53b30408177d4a383041))
* **rbac:** permisos de modelo en tax y en la configuración de workflow; reparar la lista de reglas ([cdf43f9](https://github.com/Patricoaa/ERPGrafico/commit/cdf43f9e40a429a61b173143986521f15314e41c))
* **rbac:** PermissionRegistry sin duplicados; permiso de Finanzas con su app correcta ([9a33dd0](https://github.com/Patricoaa/ERPGrafico/commit/9a33dd07eb943167823396a8485219b536534c4c))
* **rbac:** registrar permisos referenciados y test de referencias ([3999d3c](https://github.com/Patricoaa/ERPGrafico/commit/3999d3ceaaedf1fd087c241a0a1fafaed043c19c))


### 💅 Styling

* **test:** fix import ordering in test_permission_registry ([c2c6262](https://github.com/Patricoaa/ERPGrafico/commit/c2c626242daf89c7ecc07d73e6ccccf421fa8756))

### [0.3.34](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.33...v0.3.34) (2026-10-29)


### 🐛 Bug Fixes

* **production:** corregir botón reabrir etapa y simplificar footer ([4ada639](https://github.com/Patricoaa/ERPGrafico/commit/4ada639882c2524f9a0697a4fb8666f17aab20d9))
* **production:** corregir doble editar MFG_CONFIG y mover acciones al header ([0d8cf50](https://github.com/Patricoaa/ERPGrafico/commit/0d8cf50d9f10af9ffa3f7435e1f524539be886a4))
* **production:** limpiar footer y altura de botones en reabrir etapas ([613fd09](https://github.com/Patricoaa/ERPGrafico/commit/613fd09a9eada28a3739ab0261c986f73018c78a))
* **production:** reabrir etapa espera la petición antes de cerrar el modal ([000cdb1](https://github.com/Patricoaa/ERPGrafico/commit/000cdb15826f74033e507452dd7d0f4fbc76f923))
* **production:** registrar event=REOPENED en historial para transiciones backward ([04c9348](https://github.com/Patricoaa/ERPGrafico/commit/04c934858f9de884cbc3cf9556606af4f8badd59))
* **production:** suprimir canRewind cuando canEdit=true y wirear WizardStageActions ([09d7913](https://github.com/Patricoaa/ERPGrafico/commit/09d7913efea23909ea61443448aade30e27352ae))
* **production:** usar h.event para kind en buildHistory en vez de h.status ([2c75274](https://github.com/Patricoaa/ERPGrafico/commit/2c7527499942e57886fffceb4779071fc95619bc))

### [0.3.33](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.32...v0.3.33) (2026-10-29)


### ✨ Features

* **production:** add external tab toggles to left sidebar, compact history chips ([9ad3b02](https://github.com/Patricoaa/ERPGrafico/commit/9ad3b022519e9db1223f9516077ab2a537457c8d))
* **production:** refactor WizardRightSidebar with 3 CollapsibleSection panels ([cd422ec](https://github.com/Patricoaa/ERPGrafico/commit/cd422ec3e4e527f5f7d8fdee3ad1567fb6ff61c8))
* **production:** wire activity sections to right sidebar, remove StageActivityPanel from center ([592efdc](https://github.com/Patricoaa/ERPGrafico/commit/592efdcdc376e1c6e3298c4658f9df3cb480c76b))
* **shared:** add CollapsibleSection reusable component ([cf47547](https://github.com/Patricoaa/ERPGrafico/commit/cf47547dbbc7812d830c9dae77aec8fb8e70ea29))


### 🐛 Bug Fixes

* **production:** align sidebar heights, unify collapse tab pattern, full-height left rail ([d0124d3](https://github.com/Patricoaa/ERPGrafico/commit/d0124d3c9197978cb77fe19579f311001859a68a))
* **production:** correct right sidebar toggle button positioning ([fa191ef](https://github.com/Patricoaa/ERPGrafico/commit/fa191efa5dac43ab924b8915e4bd8560c220c579))
* **production:** full-height sidebars outside TabBar, icon rail when right rail collapsed ([1bf7473](https://github.com/Patricoaa/ERPGrafico/commit/1bf7473f31d53d2bb58e5a111f56d7e0c6e8e799))

### [0.3.32](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.31...v0.3.32) (2026-10-29)


### ✨ Features

* **production:** read-only mode and icon-in-rail redesign for SaleOrderProductStep ([f649ebe](https://github.com/Patricoaa/ERPGrafico/commit/f649ebed2923fc46772d2a0f136f0d544cfdb2dd))

### [0.3.31](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.30...v0.3.31) (2026-10-29)


### ⚙️ Refactors

* **production:** distill compact WorkOrderKanban card with essential OT info ([f17a9ab](https://github.com/Patricoaa/ERPGrafico/commit/f17a9ab95d9963c832db9057a94aabfd078b1b32))


### ✨ Features

* **entity-view:** offer view modes from the entity registry viewPolicy ([edfd3c8](https://github.com/Patricoaa/ERPGrafico/commit/edfd3c8af481e9fddbd661b693057e81a430afc8))
* **hub:** show warning ring when manufacturable lines lack work orders and add inline OT creation ([6ca6d54](https://github.com/Patricoaa/ERPGrafico/commit/6ca6d54f3a0e8dba06eaff7378fb7e3a74751969))
* **production:** enable MFG_CONFIG editability and refine wizard creation steps ([f31b668](https://github.com/Patricoaa/ERPGrafico/commit/f31b668662e7bbb28343d4debab9ff6bd6b9e087))
* **production:** enhance StageActivityPanel history timeline and wizard step navigation ([389aba2](https://github.com/Patricoaa/ERPGrafico/commit/389aba20817e19bb20a6f948995f3f620d6ef2a5))
* **production:** Factory icon, inline warnings, unified stage headers ([ba90847](https://github.com/Patricoaa/ERPGrafico/commit/ba90847d0894f604387ff1214e5696359ae49171))
* **production:** step headers with mode actions, delete WizardStageNotice ([fff7d1b](https://github.com/Patricoaa/ERPGrafico/commit/fff7d1be9c21f000fa3bb2fa90246a7458b11f26))
* **production:** workorder viewPolicy card-default + kanban toolbar + full-height kanban ([39d5e05](https://github.com/Patricoaa/ERPGrafico/commit/39d5e05bdfcd7d9045555845e82a891efa575d6d))
* **production:** WorkOrderWizard — StageActivityPanel, step headers, inline spec editing ([18bc000](https://github.com/Patricoaa/ERPGrafico/commit/18bc00083eb00a2731ce89678d5eded0b4c3f39a))
* **workspace:** entity create/edit panels as workspace tabs ([82f77d6](https://github.com/Patricoaa/ERPGrafico/commit/82f77d6159b1d55c3b1027f219a92f5a38d3f53d))


### 🐛 Bug Fixes

* **drawers:** keep the post-save close inside handleSubmit ([9ec7d27](https://github.com/Patricoaa/ERPGrafico/commit/9ec7d275616175bf10640f01a041895f627daab6))
* green test suites and zero lint errors ([4f896e4](https://github.com/Patricoaa/ERPGrafico/commit/4f896e4aba01edbb639c6d5e8e9dc6d3d616b74b))
* **production:** align kanban stages with WorkOrderWizard production phases ([5156a3b](https://github.com/Patricoaa/ERPGrafico/commit/5156a3bf32821e2009c6f6ab8dfe353e481214aa))
* **production:** fix product selection in SaleOrderProductStep and add CardRail to cards ([58291aa](https://github.com/Patricoaa/ERPGrafico/commit/58291aa74dfa81d1901204973d578369ca4d0fe7))
* **production:** harden OT annulment — block FINISHED, require reason, guard consumptions ([a08b7e6](https://github.com/Patricoaa/ERPGrafico/commit/a08b7e64a5f57e5ff61efd229ca48ec95b422d41))
* **production:** render warnings and confirmations in modal dialogs instead of embedded drawer ([f385fc4](https://github.com/Patricoaa/ERPGrafico/commit/f385fc47c6eae4a62b548dc02743b826b7c0825e))
* **production:** server-owned OT stage graph and OT creation flow audit ([b204c91](https://github.com/Patricoaa/ERPGrafico/commit/b204c91731357cd62027f915a49df09f27273b07))
* **production:** update module defaultUrl to use view=card for production ([d0b0eac](https://github.com/Patricoaa/ERPGrafico/commit/d0b0eac02f1ffc70902df1df7923ff57bc762f9d))
* **rail:** pass pointer events through content overlay to stretched-link button ([e8f055c](https://github.com/Patricoaa/ERPGrafico/commit/e8f055c428626f1d3dcd17a7d9ad370d79d41df8))
* **workspace:** close tabs on save and show where the change landed ([cafe7ab](https://github.com/Patricoaa/ERPGrafico/commit/cafe7ab0118901b8310439ee66de8cc628f0f5b3))

### [0.3.30](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.29...v0.3.30) (2026-10-26)


### 📚 Documentation

* **contracts:** document sheet header, tab rule, embedded table and source-document rules ([d40bf0c](https://github.com/Patricoaa/ERPGrafico/commit/d40bf0c25e79e18ef151da928913c20894ccce1b))

### [0.3.29](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.28...v0.3.29) (2026-10-26)


### 🚀 Maintenance

* **env:** remove NEXT_PUBLIC_DRILLDOWN_STACK from .env.dev ([1b7f5d4](https://github.com/Patricoaa/ERPGrafico/commit/1b7f5d4a892764ee6fef0f79601e22168a8aaff7))

### [0.3.28](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.27...v0.3.28) (2026-10-26)


### 🐛 Bug Fixes

* **drawers:** document sheet anatomy polish ([c24f52f](https://github.com/Patricoaa/ERPGrafico/commit/c24f52fe16950b36e27ea058063da845b6c4ddf7))

### [0.3.27](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.26...v0.3.27) (2026-10-26)


### ✨ Features

* **workspace:** drill-down by tabs is the only behaviour; remove NEXT_PUBLIC_DRILLDOWN_STACK ([226a055](https://github.com/Patricoaa/ERPGrafico/commit/226a05505251da27339f4dd741a5a720ca7c1c1b))

### [0.3.26](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.25...v0.3.26) (2026-10-26)


### 📚 Documentation

* ADR-0094 + amend ADR-0093 / design-system / contracts (governance) ([a18ecbe](https://github.com/Patricoaa/ERPGrafico/commit/a18ecbe91fe0bffc71914574b85e9e88844ad216))
* Governance Phase 3 — ADR-0094 updated + ADR-0095 new + contracts updated ([eb2eb54](https://github.com/Patricoaa/ERPGrafico/commit/eb2eb549b6d6fb343f1d4b0171e21dcbf75bdd94))
* Governance Phase 4 — ADR-0096 + contracts updated + ADR-0095 amended ([b8fd5d6](https://github.com/Patricoaa/ERPGrafico/commit/b8fd5d6166d39a44a706ec116b8ef00ec1a9b5f9))
* renumber work order rail ADR to 0099 after base merge ([985c2c1](https://github.com/Patricoaa/ERPGrafico/commit/985c2c1a59c5ddb037d73a6ab32d72a6c72cf1f9))


### 🐛 Bug Fixes

* **cards:** notched-field CSS excludes role=radio (ChoiceCard in LabeledContainer) ([9346059](https://github.com/Patricoaa/ERPGrafico/commit/93460590d5c8481bf28caab51d00509bb2b6c1d8))
* **cards:** remove unused destructuring in ChoiceCard (eslint warning) ([17a8696](https://github.com/Patricoaa/ERPGrafico/commit/17a869615a5de5f84e8e520722d717bc33837121))
* **cards:** restore horizontal layout for CardRow + drop duplicated LabeledContainer ([a473bea](https://github.com/Patricoaa/ERPGrafico/commit/a473bea7d38f6174176de66e6070a0a3c05aae19))
* **dev-server:** avoid next-server OOM kill — frontend 6G, celery concurrency=1, optimizePackageImports ([bb65c6e](https://github.com/Patricoaa/ERPGrafico/commit/bb65c6ed127cca61e1b2f3f9b3e955815110311f))
* **documents:** stop DocumentRefLink click from bubbling to clickable rows ([53bf6a4](https://github.com/Patricoaa/ERPGrafico/commit/53bf6a4622fbcab5e006d27a92f5d232fa21e5b4))
* **drilldown:** name the record in the unsaved-changes dialog and stop clipping its buttons ([19f6d57](https://github.com/Patricoaa/ERPGrafico/commit/19f6d57a5ec4760285fa74fdad93baa487b84916))
* **entity-view:** align EntityCard.Skeleton anatomy and Collection loading layout ([8f4cc55](https://github.com/Patricoaa/ERPGrafico/commit/8f4cc55b43466e3673b7e047bd04288f8d75c3db))
* **entity-view:** card click always opens; bulk and dock use the check mark (ADR-0097) ([03e2bd4](https://github.com/Patricoaa/ERPGrafico/commit/03e2bd427b5568bbc4822a3c2316adc81cc41e18))
* **entity-view:** replace <p> with <div> in EntityCard caption slots to prevent hydration errors ([163c861](https://github.com/Patricoaa/ERPGrafico/commit/163c8611b187bb05b72ce9757f39e7cf3a13acb3))
* **forms:** initialize react-hook-form in a layout effect ([ef918f3](https://github.com/Patricoaa/ERPGrafico/commit/ef918f3125a0c588fbc55eb14bfabbc5f93b1eca))
* **production:** make work order rail actions keyboard and touch accessible (Direction C, phase 2) ([05e990e](https://github.com/Patricoaa/ERPGrafico/commit/05e990e017316f1d9ed6a1458672201c770a7e35))
* **sales,purchasing:** expose display_id in fulfillment serializers and drawers ([fdba18d](https://github.com/Patricoaa/ERPGrafico/commit/fdba18d9a6e564aa745431b1b837b89c36067d80))
* **sales:** use compound rowId for unified sale fulfillment entity ([df9405a](https://github.com/Patricoaa/ERPGrafico/commit/df9405acc4896f7173445e201faa461c420d04c5))
* **ui:** EntityCard.Media rounded-t-md → rounded-t-sm (Phase 2a.3) ([469dece](https://github.com/Patricoaa/ERPGrafico/commit/469decef0088d3503ac370ce62a97007fd22c9ad))
* **workspace:** panel drawers are not dismissed by outside clicks; page tab returns to the list ([2aa5fd1](https://github.com/Patricoaa/ERPGrafico/commit/2aa5fd1e74a843502c4be9886c261037664faabd))


### ✨ Features

* **billing:** distinguish DTE types visually, harmonize folio format ([6649a9d](https://github.com/Patricoaa/ERPGrafico/commit/6649a9dcd6c8949fe7e4b9fa5b43eeef7f4405ee))
* **cards:** card family — roles, shared surfaces, InfoBlock and ratchet (ADR-0097) ([0abaef8](https://github.com/Patricoaa/ERPGrafico/commit/0abaef8df5144bfb1202d20e2f1c273b0f6a15f4))
* **cards:** ChoiceCard light variant — intrinsic height, control border, empty-circle rail, full-height lead ([39ff0d2](https://github.com/Patricoaa/ERPGrafico/commit/39ff0d29cd9aa8120d1e7c7fd7c3e4462168b819))
* **cards:** ChoiceCard variant=light + SelectionRail + light anatomy tokens ([22c4fe2](https://github.com/Patricoaa/ERPGrafico/commit/22c4fe2d9a60912cf053d8251da46efe5950e09c))
* **cards:** migrate 7 sites to ChoiceCard variant=light (14 instances) ([89c3b7d](https://github.com/Patricoaa/ERPGrafico/commit/89c3b7d926c9f677f873754cef1d17aef8c2c48a))
* **drilldown:** breadcrumbs and module indicator in stacked drawers (ADR-0100 phase 4) ([cb3d44e](https://github.com/Patricoaa/ERPGrafico/commit/cb3d44e1b6f6f07a5eae670eccbc2d6b478318ff))
* **drilldown:** extend unsaved-changes guard to URL-driven drawers and ProductDrawer ([b9c120c](https://github.com/Patricoaa/ERPGrafico/commit/b9c120c51d04b904990de96f8a8e460abc9129f7))
* **drilldown:** pin documents as chips in the trail (ADR-0100 phase 5) ([11859bd](https://github.com/Patricoaa/ERPGrafico/commit/11859bdbcbd0b0f5d9184f56a20a1e0a7557e85a))
* **drilldown:** single openDocument entry point with stack-over-list mode behind a flag (ADR-0100) ([ee95ac6](https://github.com/Patricoaa/ERPGrafico/commit/ee95ac65dae6dbf5ed773435f43c648263693b57))
* **drilldown:** stack travels in ?stack= (Back/Forward, reload, shared links) (ADR-0100 phase 5) ([e39cbe9](https://github.com/Patricoaa/ERPGrafico/commit/e39cbe9d0cf6bc3cfdd8f8b67620ff2ce6c7bb9a))
* **drilldown:** unsaved-changes guard blocks opening, going back and closing ([793ecd0](https://github.com/Patricoaa/ERPGrafico/commit/793ecd07d52c7a37a684d855f3a93c01e95bfaa6))
* **drilldown:** unsaved-changes guard for payroll, delivery and partner drawers ([cd0b818](https://github.com/Patricoaa/ERPGrafico/commit/cd0b8188a620fb930b9dc2c23d09966361ce1087))
* **drilldown:** X/Escape pop one level of the stack instead of clearing it (ADR-0100) ([380d915](https://github.com/Patricoaa/ERPGrafico/commit/380d915bd473cc0db902cfc5e61874ca4a00eb2b))
* **entity-view:** catalog and document card templates across entities (ADR-0097) ([7b4415d](https://github.com/Patricoaa/ERPGrafico/commit/7b4415d75164bb52a82b918367e4c316a14b9949))
* **entity-view:** complete card family anatomy and catalog pilots (ADR-0097) ([7a1eae5](https://github.com/Patricoaa/ERPGrafico/commit/7a1eae5b4b007a68ad5346c6d36d30e0192287c5))
* **entity-view:** embed order detail lines into card footer and omit lines in tax document cards ([33dda9a](https://github.com/Patricoaa/ERPGrafico/commit/33dda9aef57824c6ebebd68c364aab76f279675f))
* **entity-view:** entity cards on the POS ProductCard anatomy (ADR-0097) ([ae741a9](https://github.com/Patricoaa/ERPGrafico/commit/ae741a9ee40e95791287daf6538545d06c882b41))
* **entity-view:** migrate EntityCard to CardSurface (Phase 2d) ([0e61114](https://github.com/Patricoaa/ERPGrafico/commit/0e611145d1468ea91d71ef604cde23fc11e91225))
* **entity-view:** move total amount to bottom-right card footer for sales, purchasing, and billing documents ([1dc4ec6](https://github.com/Patricoaa/ERPGrafico/commit/1dc4ec632ce4e688c7bcea6ba6337c8ec7a31f71))
* **entity-view:** ribbon selection language, bulk click-to-select and last entities (ADR-0097) ([19f8176](https://github.com/Patricoaa/ERPGrafico/commit/19f81764ac29782969e34ca283e3ad6f21210270))
* **entity-view:** toolbar view buttons derive from entity viewPolicy ([f1cc115](https://github.com/Patricoaa/ERPGrafico/commit/f1cc1155786e7f4943ed756bf841f099be79a85a))
* **inventory:** migrate ProductManufacturingTab to ChoiceGroup + ChoiceCard (Phase 2c continued) ([d671c4f](https://github.com/Patricoaa/ERPGrafico/commit/d671c4fe91d5912796eaa5fd45862724bf003efd))
* **inventory:** product catalog card pilot with status line, footnote and muted slots (ADR-0097) ([0d232e0](https://github.com/Patricoaa/ERPGrafico/commit/0d232e02cb2a58f9a23e0d064d2bc4a9114b984c))
* **pos:** expose session_local_id as temporary draft number + phase icon in top strip ([ddc629b](https://github.com/Patricoaa/ERPGrafico/commit/ddc629bbdd3d11cfaec586c9c5c7d5b68dffa72f))
* **pos:** expose session_local_id as temporary draft number in top strip and list ([e539d60](https://github.com/Patricoaa/ERPGrafico/commit/e539d60b608031f9c363f60825338be302611e90))
* **pos:** harmonize manufacturing step aesthetics ([b22beb4](https://github.com/Patricoaa/ERPGrafico/commit/b22beb4d95e01df89c08aecd272c8599940efba9))
* **pos:** harmonize manufacturing step aesthetics — MfgLineCard aligned to ProductGrid ([41e8fec](https://github.com/Patricoaa/ERPGrafico/commit/41e8fec6f75a9e1de87d1c05f49803b2fb7eeded))
* **pos:** migrate VariantSelectorModal to CardRow (Phase 2a.1) ([36128ea](https://github.com/Patricoaa/ERPGrafico/commit/36128ea663fdfc3c3b2c44c4b22a003cc024ec31))
* **production:** collapsible work order rail with persisted preference (Direction C, phase 3) ([d5945ee](https://github.com/Patricoaa/ERPGrafico/commit/d5945ee95dda3d4176f048f53919cd96e3144aa5))
* **production:** handle terminal work order states in rail and footer (Direction C, phase 5) ([e1bb5ae](https://github.com/Patricoaa/ERPGrafico/commit/e1bb5ae19e8b402daa6d7c9569ba4c78608f4dea))
* **production:** migrate OriginSelectionStep to CardSurface (Phase 2b) ([99a01d4](https://github.com/Patricoaa/ERPGrafico/commit/99a01d4a9e3f187bdcd76c92c770d09ef542da65))
* **production:** migrate SaleOrderProductStep to CardSurface + CardRow (Phase 2a.2) ([4259c13](https://github.com/Patricoaa/ERPGrafico/commit/4259c13096d8e9ee96e5438b6bd7007cf95d7770))
* **production:** replace mobile stage select with status drawer (Direction C, phase 4) ([3c6d16d](https://github.com/Patricoaa/ERPGrafico/commit/3c6d16dc7af30ac70ce1fe5209441c5d2c913b5b))
* **production:** stage evidence model for work order rail (Direction C, phase 0) ([ac1d4d2](https://github.com/Patricoaa/ERPGrafico/commit/ac1d4d22c793293e0822e5377fea617377b0e5d0))
* **production:** turn work order rail into a status board (Direction C, phase 1) ([5e5c622](https://github.com/Patricoaa/ERPGrafico/commit/5e5c622ae9292eeb7a555e3d2893de5b287bfae6))
* **purchasing,billing:** add /purchasing/docs deeplink, harmonize card lines detail, and resolve invoice hubstatus rail ([5d80db0](https://github.com/Patricoaa/ERPGrafico/commit/5d80db0f567124a9c6177599062037a911e0d892))
* **sales,purchasing:** default to sales orders, add /sales/docs deeplink, and resolve completed orders to success rail ([ff5187c](https://github.com/Patricoaa/ERPGrafico/commit/ff5187c66c80b5b7765b456f4b2c24ca2357ff26))
* **settings:** migrate PartnerContributionWizard to ChoiceGroup + ChoiceCard (Phase 2c continued) ([80367c4](https://github.com/Patricoaa/ERPGrafico/commit/80367c40f81d87700472544b9007de25692aff80))
* **settings:** migrate PartnerWithdrawalWizard to ChoiceGroup + ChoiceCard (Phase 2c continued) ([3c9c20f](https://github.com/Patricoaa/ERPGrafico/commit/3c9c20f8c0d0c51f4ce93aa4dcfe23cd7fc71833))
* **treasury:** add consolidated bank overview and bank filters ([e0ef987](https://github.com/Patricoaa/ERPGrafico/commit/e0ef987f54cd369e5f118b948bedcdddf79826f1))
* **treasury:** promote bank management in bank center rail ([ca968df](https://github.com/Patricoaa/ERPGrafico/commit/ca968dfc4febfeb8550e2fcd3ecd24622efc3242))
* **ui:** dynamic icons and state contrast for fulfillments and treasury movements ([ef389ac](https://github.com/Patricoaa/ERPGrafico/commit/ef389ac88d7e2844f2148656f0458a40a7746d3f))
* **ui:** extract card anatomy kit (tokens + CardSurface + CardRail) ([7eff66b](https://github.com/Patricoaa/ERPGrafico/commit/7eff66b6f0f2a566208b7c361cbae7da20886a17))
* **ui:** extract card anatomy kit + row variant (Phase 1) ([7bfcad5](https://github.com/Patricoaa/ERPGrafico/commit/7bfcad5a977cb9c3217feb50f8afec5f2ddd6ef3))
* **workspace:** permanent tab bar with per-page ephemeral document and tool tabs (ADR-0101) ([4d1c473](https://github.com/Patricoaa/ERPGrafico/commit/4d1c4730c10f3f0cea1c3d53a88494f837c19d25))
* **workspace:** tab bar replaces the topbar; page is the first tab, no sibling pages or calculator button (ADR-0101) ([12eb084](https://github.com/Patricoaa/ERPGrafico/commit/12eb084736debcffc8d9c0d43d21680d73c136ea))
* **workspace:** tab panels are always full-size and block the page underneath (ADR-0101) ([945f670](https://github.com/Patricoaa/ERPGrafico/commit/945f670bf4eb3ba7e393b3273e847d9386fa201f))


### 🚀 Maintenance

* **backend:** remove debug scripts ([ddf1f53](https://github.com/Patricoaa/ERPGrafico/commit/ddf1f53f955aa156d319394aca18f4d19e7d7c0b))
* **dev-server:** server-cleanup.sh — weekly disk prune + 88% RAM ceiling guard ([419d074](https://github.com/Patricoaa/ERPGrafico/commit/419d0746cf13bc7fe119cd311f5c485026115fae))
* **layout:** remove empty UserActions ([4797c6f](https://github.com/Patricoaa/ERPGrafico/commit/4797c6f276da1018fbcf000e5a0406570f2b9b4f))
* remove CardRow.tsx from previous session (not part of this feature) ([2a442c4](https://github.com/Patricoaa/ERPGrafico/commit/2a442c4b919fb5fa27149cb2c704401f7b5f4478))
* remove CardRow.tsx from previous session (not part of this feature) ([49cca1c](https://github.com/Patricoaa/ERPGrafico/commit/49cca1c9113b5088c295b1d87942597493b2de41))


### 🧪 Testing

* fix stale contract tests and the compact card footer padding ([6cac2c2](https://github.com/Patricoaa/ERPGrafico/commit/6cac2c2023bf3d8e74421e5925af45f13dc2dca3))
* **production:** align stale wizard title expectations ([61273c0](https://github.com/Patricoaa/ERPGrafico/commit/61273c0734eec1e05641be42783548aa326f2b22))
* **typography:** breadcrumb contract now reads the workspace tab bar (ADR-0101) ([05d0971](https://github.com/Patricoaa/ERPGrafico/commit/05d09716fb00b93885678bcee69d8d57df4d4def))


### ⚙️ Refactors

* **entity-view:** remove AutoEntityCard + DataTableView (Phase 2d cleanup) ([601bace](https://github.com/Patricoaa/ERPGrafico/commit/601bace5002bc8b4ca929a6300e63f71a6abdd9a))
* **pos:** migrate card family to anatomy kit + 8px radius ([557b43d](https://github.com/Patricoaa/ERPGrafico/commit/557b43d4313065b9bd32e735bcfdc897d559b781))
* **types:** type tax, treasury, sales and profit-distribution reads at the source ([c19aa17](https://github.com/Patricoaa/ERPGrafico/commit/c19aa17c4546066b56f71793e2603bc301d69b0b))
* **ui:** align interactive card family to 8px radius (rounded-sm) ([a14bcca](https://github.com/Patricoaa/ERPGrafico/commit/a14bcca3560bf5d6b4c139565dbbba7040b55afa))
* **ui:** remove RadioCard — fully migrated to ChoiceCard (Phase 2c complete) ([5cbca8f](https://github.com/Patricoaa/ERPGrafico/commit/5cbca8ffe7a7ee5d899bddfe0e4ddb551730db2d))

### [0.3.25](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.24...v0.3.25) (2026-10-22)


### 💅 Styling

* **data-table:** align body bg, last-row border, toolbar spacing + DraftCartsClientView cells ([cafb23c](https://github.com/Patricoaa/ERPGrafico/commit/cafb23c05b24fad773773f3eda9e4045e450aaae))
* **data-table:** harmonize header style with entity-view (border-b, bg-background) ([6f888c4](https://github.com/Patricoaa/ERPGrafico/commit/6f888c49ea739eca0a4d88ffecda24a2d9195e0c))


### 🚀 Maintenance

* add pytest-benchmark and docs volume mount ([2abdc33](https://github.com/Patricoaa/ERPGrafico/commit/2abdc339d8d53b00e09e34900a11ce511fad6f54))
* **entity-view:** oleada 0 — ratchet de consumidores antiguos, receta de migración y alineación de lo migrado (ADR-0087) ([7eb0970](https://github.com/Patricoaa/ERPGrafico/commit/7eb0970689ec7fc06becdc713edcb90fc1881010))
* **frontend:** eliminar archivo stray frontend/{{? (limpieza final) ([2d23411](https://github.com/Patricoaa/ERPGrafico/commit/2d23411720c8b4757d3ec99af344768fe3a6f35b))


### ✨ Features

* **accounting:** add CFCategory.UNMAPPED for bridge accounts ([56e9be9](https://github.com/Patricoaa/ERPGrafico/commit/56e9be96a8d61b17fbbd2bd583be9e03fc364c32))
* **accounting:** EditPolicy en año fiscal; baseline de ADR-0091 vacía ([2f8973f](https://github.com/Patricoaa/ERPGrafico/commit/2f8973f4dc934b390a621f37df21a38459f1aa83))
* **accounting:** journal entry lines use Collection table system ([855295d](https://github.com/Patricoaa/ERPGrafico/commit/855295dfbb845fa105c9235665669a563b6e5868))
* **accounting:** kind ledgerDate + formateador formatTimeOfDay (prereq C3) ([519002f](https://github.com/Patricoaa/ERPGrafico/commit/519002f5f02de797d625ed50570c41198e7968b8))
* **accounting:** remove 'Ver Libro Mayor' action from accounts table ([f7bd6e8](https://github.com/Patricoaa/ERPGrafico/commit/f7bd6e8b675142d117b231995acdba034fec034a))
* add Caps Lock indicator and show/hide password toggle to LabeledInput ([e4f9ca1](https://github.com/Patricoaa/ERPGrafico/commit/e4f9ca1b1631766c38cc5f755ba3acb0157ee664))
* adjust table vs card default views per NN/g guidelines ([34c683e](https://github.com/Patricoaa/ERPGrafico/commit/34c683e2cceac62bb67a6db4b95079bb10b0e3c7))
* **billing:** copia fiscal de la contraparte al emitir la factura ([6a5b66e](https://github.com/Patricoaa/ERPGrafico/commit/6a5b66e9bfe66c3018bf149d8df926f94eba69bc))
* **contacts:** EditPolicy en transacciones de socios y resoluciones de utilidades (ADR-0091) ([1ca2db3](https://github.com/Patricoaa/ERPGrafico/commit/1ca2db34789fbf2b1aafa70b6269eda2cddcd13d))
* **core,frontend:** los formularios deshabilitan los campos congelados (ADR-0091) ([c0e25f2](https://github.com/Patricoaa/ERPGrafico/commit/c0e25f24ab6c521f2e74ad55b4f527c86d9021b5))
* **core:** datos maestros con historia congelan campos clave (ADR-0091, clase C) ([f39d5d3](https://github.com/Patricoaa/ERPGrafico/commit/f39d5d379c089dfebc337d63c886f65017afa3f4))
* **core:** EditPolicy (ADR-0091) + bloqueo de movimientos de tesorería y liquidaciones ([52955fa](https://github.com/Patricoaa/ERPGrafico/commit/52955fa044eea9cee37c46a4c51a1469fd6609bf))
* **documentos:** Fase 2/F3 — listas propias de despachos, recepciones y devoluciones (ADR-0090) ([2044410](https://github.com/Patricoaa/ERPGrafico/commit/2044410fed95d1721bd8fcf529a5ebd11caf7a81))
* **entity-view:** filas jerárquicas (tree) en el núcleo + plan de cuentas migrado (ADR-0087) ([9703710](https://github.com/Patricoaa/ERPGrafico/commit/97037105923b75933157ffb10d10900ad570da0a))
* **entity-view:** oleada B4 — WorkOrders entity definition + PageClient migration ([38ae475](https://github.com/Patricoaa/ERPGrafico/commit/38ae47588631b60294c8aad1e4da63d0527e654b))
* **entity-view:** oleada C2 — 3 entity definitions (tarjetas de crédito treasury) ([e8d0e4c](https://github.com/Patricoaa/ERPGrafico/commit/e8d0e4cdadc6665b26bdde114ae41e2b532ebeff))
* **entity-view:** oleada C3 — 5 entity definitions (credits + ledgers) ([55e6933](https://github.com/Patricoaa/ERPGrafico/commit/55e6933ac16f6256b5965d10cf5cbc2c0067d36f))
* **entity-view:** oleada C4 — 6 entity definitions (inventory stock) ([4b15372](https://github.com/Patricoaa/ERPGrafico/commit/4b153721e4b7e5e1c9a8389ad32beced92abbb4d))
* **entity-view:** oleada C5 — 2 entity definitions (bank reconciliation) ([aeafaaa](https://github.com/Patricoaa/ERPGrafico/commit/aeafaaae59d135b584dcc559816e603ea80b8b16))
* **entity-view:** oleada D1 — 6 embedded tables migradas a entity-view ([bbd4a41](https://github.com/Patricoaa/ERPGrafico/commit/bbd4a412c3f7e4591f0cf368446fb554b5f2cb88))
* **entity-view:** oleada D2 — ContactDrawer + 4 *Fields migrados a entity-view ([13b606f](https://github.com/Patricoaa/ERPGrafico/commit/13b606fabe4bd831df9a9f0c7cd95d24b9960aea)), closes [#3](https://github.com/Patricoaa/ERPGrafico/issues/3)
* **entity-view:** oleada D3 — PartnerProfileTab + LoanRegisterDrawer migrados a entity-view ([0e217d1](https://github.com/Patricoaa/ERPGrafico/commit/0e217d1c31bee47073dfcec156dd9dfb99ce4073))
* **entity-view:** oleada E1 — 4 tablas embebidas simples migradas a entity-view ([c597c54](https://github.com/Patricoaa/ERPGrafico/commit/c597c5421f70a87baf2d995c80826ae5108c81d5))
* **entity-view:** oleada E2 — AuditPageClient + JobsView migrados a entity-view ([6ef597a](https://github.com/Patricoaa/ERPGrafico/commit/6ef597ac616d1a4eb6006effbb113c06606a385f))
* **entity-view:** oleada E3 — LoanDetailModal + ProfitDistributionsTab + BOMManager migrados a entity-view ([7b0f410](https://github.com/Patricoaa/ERPGrafico/commit/7b0f410adfb8da6ea3259e04a7edfc22307ec02a))
* **entity-view:** oleada E4 — Step2_ManufacturingDetails + MaterialAssignmentStep + RectificationStep migrados a entity-view ([7c3db32](https://github.com/Patricoaa/ERPGrafico/commit/7c3db32a8d66bbb930a5a69ab5a50f72c81e11fa))
* **entity-view:** oleada E5 — HRSettingsView + InitialCapitalModal + AddPartnerModal migrados a entity-view ([d2da7a5](https://github.com/Patricoaa/ERPGrafico/commit/d2da7a5e5bb70869f782005e9b2b25d8ca82208e))
* **entity-view:** oleada F — AccountSelector + InventoryCountDetailDrawer migrados a entity-view ([b0dc40e](https://github.com/Patricoaa/ERPGrafico/commit/b0dc40e46702d9b84b3ee8bf15902442ae93e4b2))
* **frontend:** add ProductCard for ProductGridPicker + CMYK ribbon utility ([283a138](https://github.com/Patricoaa/ERPGrafico/commit/283a138cca1d27c418b947a95d62878a1ac93001))
* **frontend:** add SelectableCard + ChoiceCard selection language ([8bb8b9e](https://github.com/Patricoaa/ERPGrafico/commit/8bb8b9e572fc98b4585744f174804d747e5c15d3))
* **frontend:** archivo pattern in 9 master-data views ([7ff1449](https://github.com/Patricoaa/ERPGrafico/commit/7ff144955738a1f62139ecea9f124f10e0fbf5bb))
* **hr,tax,treasury:** anulación de pagos de liquidación y F29 (ADR-0091) ([bc97994](https://github.com/Patricoaa/ERPGrafico/commit/bc97994779abf2b7f90dd0e33a834eb8e33ddaf0))
* **hr,treasury,inventory:** congelar concepto, método de pago y ubicación con historia (ADR-0091) ([d21bb57](https://github.com/Patricoaa/ERPGrafico/commit/d21bb5700c7c224e475950f787d6314e5db2c325))
* **hr:** anticipos desacoplados de liquidación + UI de vinculación en PayrollDetailView ([4ab7423](https://github.com/Patricoaa/ERPGrafico/commit/4ab742305c8fde750ce33b9bf5019907bd8ce756))
* **hr:** ciclo de vida del anticipo de sueldo con anulación (ADR-0091) ([a300386](https://github.com/Patricoaa/ERPGrafico/commit/a300386abfe96aa0fa080360ae906d3edf66638a))
* **inventory:** add variant hints and manufacturable quantity to product list ([9d00508](https://github.com/Patricoaa/ERPGrafico/commit/9d00508dceb68fb627181fffa64992b45bcc6727))
* **inventory:** move Stock Report from Reports to Operations ([7c86b07](https://github.com/Patricoaa/ERPGrafico/commit/7c86b072cd1fcd381c2d4866d3f80a5f97b9c280))
* **inventory:** StockMove declara EditPolicy inmutable (ADR-0091) ([2177b3d](https://github.com/Patricoaa/ERPGrafico/commit/2177b3dbfb78b5129931a1c609143fba61ba1f3e))
* **navigation:** centralizar títulos y metadata SEO system-wide ([25e43a6](https://github.com/Patricoaa/ERPGrafico/commit/25e43a64f8462c196f9fa3e75eada5ebccc915c6))
* **nav:** normalize config labels across all modules ([b28d8e2](https://github.com/Patricoaa/ERPGrafico/commit/b28d8e23b9f7e4016dc56e63ea033f66d29367d7))
* replace mass-selection checkboxes with SelectionRing (CmykRing-based) ([c31a33d](https://github.com/Patricoaa/ERPGrafico/commit/c31a33da5e1edbafac9b831315f3d843ec68ad35))
* **sales,purchasing:** EditPolicy en despachos, devoluciones y recepciones (ADR-0091) ([b7a64fd](https://github.com/Patricoaa/ERPGrafico/commit/b7a64fdb4023de3949531ca306f36f36468b44a4))
* **shared:** spike entity-view — definiciones de entidad semánticas + composición por superficie (ADR-0087 Accepted) ([b8f1eec](https://github.com/Patricoaa/ERPGrafico/commit/b8f1eec55bfabbbb3325b7b97d715e351d401a39))
* **tax,hr:** EditPolicy para F29 y pagos de liquidación (ADR-0091) ([44a8cfe](https://github.com/Patricoaa/ERPGrafico/commit/44a8cfea1ac508b73e1cec5702204f9fbd5080f1))
* **treasury,contacts:** cheques y demás dueños de movimientos con EditPolicy (ADR-0091) ([48f7a1d](https://github.com/Patricoaa/ERPGrafico/commit/48f7a1d0f408a8cc140a100bbee2e4d80b3ab979))
* **treasury:** cumplimiento completo del patrón Archivo (Phase 2 backend) ([0d801a7](https://github.com/Patricoaa/ERPGrafico/commit/0d801a7a9800e48f2dc42d657e427f2095d15200))
* **treasury:** EditPolicy en cartolas, lotes de terminal, cargos de tarjeta y arqueos (ADR-0091) ([9fd6ed4](https://github.com/Patricoaa/ERPGrafico/commit/9fd6ed462e435df879e5df76f8f9d0b9733991ff))
* **treasury:** riel con todas las sub-vistas y agregados de Centro de Bancos ([8e8ede0](https://github.com/Patricoaa/ERPGrafico/commit/8e8ede0f5dc18041618e0644ee9ff800a285ddd8))


### 🧪 Testing

* **billing, treasury:** use AccountingSettings singleton pattern ([d572af6](https://github.com/Patricoaa/ERPGrafico/commit/d572af62a734d52717a9974de6fc60ca007ffa4f))
* **contacts:** add time mocking for deterministic credit portfolio tests ([457ada8](https://github.com/Patricoaa/ERPGrafico/commit/457ada87d8dd9b025dddf032d88461d24a3631a1))
* **core:** regenerate cash flow snapshots for UNMAPPED category ([b64af72](https://github.com/Patricoaa/ERPGrafico/commit/b64af72f62f79157882368bbb5b9d02f3415d656))
* **frontend:** add product card model tests for ProductGridPicker ([833344e](https://github.com/Patricoaa/ERPGrafico/commit/833344eadae7d156cbc2f71a8c24795967ad6cd7))
* **frontend:** add selector contract tests for defaults and typography ([d9a895f](https://github.com/Patricoaa/ERPGrafico/commit/d9a895f2d2dabe7a6fa445f6c1c3b84c8ceb2863))
* **frontend:** add stories for ProductCard, ProductGrid, MfgDetailLine ([b1b1d50](https://github.com/Patricoaa/ERPGrafico/commit/b1b1d506285651e82f71902208357987463f98df))


### ⚙️ Refactors

* **accounting,tax:** oleada B2 entity-view — asientos e impuestos (ADR-0087) ([9bd0bed](https://github.com/Patricoaa/ERPGrafico/commit/9bd0bed9d45838b455c5042e3f0320445928389f)), closes [#7](https://github.com/Patricoaa/ERPGrafico/issues/7)
* **accounting:** canonize JournalEntryDrawer into Sheet + FormDrawer ([27d4527](https://github.com/Patricoaa/ERPGrafico/commit/27d4527b2d035ff6ef2807beed9365289c3a3bb2))
* **billing,sales,purchasing:** factura, OV y OC usan EditPolicy (ADR-0091) ([d750985](https://github.com/Patricoaa/ERPGrafico/commit/d750985cb4815113114045b7081e2e65f4af17d4))
* **billing:** oleada B1 entity-view — facturación (ADR-0087) ([c03a9f5](https://github.com/Patricoaa/ERPGrafico/commit/c03a9f5563a5e9cf790e0b8f1c1b40ac26abeb22))
* **buttons:** eliminar ActionSlideButton, ghost-cmyk y el gradiente CMY (fase 3) ([03a849c](https://github.com/Patricoaa/ERPGrafico/commit/03a849c8d62d265594ebf7f3abf7d098f51af006))
* **buttons:** migrar los 73 sitios de ActionSlideButton a Submit/Danger (fase 2) ([49e4d61](https://github.com/Patricoaa/ERPGrafico/commit/49e4d612f440d186b917adaa0b512f9bce98c74a))
* **buttons:** SubmitButton/DangerButton sobre shadcn Button sin animación (fase 1) ([ab5393c](https://github.com/Patricoaa/ERPGrafico/commit/ab5393c4a2d723f02ad3ae6150cedbb507a74197))
* consolidate UI components across settings views ([d95749a](https://github.com/Patricoaa/ERPGrafico/commit/d95749aa8bc8c76dfd4a447ef006d1a7eea15c78))
* **DataTable:** rewrite embedded+classic to single-table sticky thead ([220f3ef](https://github.com/Patricoaa/ERPGrafico/commit/220f3ef596e5f00b7715555e86b0cd8bb58ed94e))
* **entity-view:** oleada C3 — pantallas créditos + libros contables ([599d3ec](https://github.com/Patricoaa/ERPGrafico/commit/599d3ec203f8c8054420418bd67b3af6955caa40))
* **finance:** use Collection system for ledger table in AccountDrawer ([1595d49](https://github.com/Patricoaa/ERPGrafico/commit/1595d49dfbbf3c00cf25e68036a396718da4eb35))
* **frontend:** checkout steps use ChoiceCard + ChoiceGroup ([98f5803](https://github.com/Patricoaa/ERPGrafico/commit/98f58033abdf580aa3d175a18dd6aacbe20378d5))
* **frontend:** ContactCardGrid uses ChoiceCard + exports ContactCard ([0643ba9](https://github.com/Patricoaa/ERPGrafico/commit/0643ba91294a96b505ebc6ddecb9d68ddb5bbdc3))
* **frontend:** EntityCard adds Media component for top strip ([03bab22](https://github.com/Patricoaa/ERPGrafico/commit/03bab22b93d1b66512fc9c3c990f0a5f29576504))
* **frontend:** media-on-top strip for entity cards + CMYK ribbon improvements ([434b28b](https://github.com/Patricoaa/ERPGrafico/commit/434b28bea2047da06b76f5f7e96a19f02211ca15))
* **frontend:** PaymentMethodSelector uses ChoiceCard + ChoiceGroup ([3b5ca4a](https://github.com/Patricoaa/ERPGrafico/commit/3b5ca4afdd3c3521a52cc3e510be574dede95696))
* **frontend:** product-card-model updates for dynamic pricing + unavailable ([8eae6ab](https://github.com/Patricoaa/ERPGrafico/commit/8eae6ab9bd0243cccf93898928cf06b5459a0114))
* **frontend:** ProductCard uses SelectableCard + updates for dynamic/unavailable ([15e0505](https://github.com/Patricoaa/ERPGrafico/commit/15e050515977188e6d0aec47cc587cb635db1dca))
* **frontend:** ProductGrid uses ProductCard component ([d4bd410](https://github.com/Patricoaa/ERPGrafico/commit/d4bd41015cdc8c9e0422adfb9ff27eba47ddf341))
* **frontend:** unify selectors with shared SelectorTrigger primitive ([9637e57](https://github.com/Patricoaa/ERPGrafico/commit/9637e57675b215cab4d01ea584c7643eee1583e8))
* **frontend:** update drawers/modals to use unified SelectorTrigger ([aa431f1](https://github.com/Patricoaa/ERPGrafico/commit/aa431f104c10ba3393aaf72475850b9df01d4b16))
* **frontend:** update ProductGridPicker consumers for ProductCard ([0f258d8](https://github.com/Patricoaa/ERPGrafico/commit/0f258d88b06117ad0bd9d852b93376865b46f2b5))
* **hr,finance:** oleada B5 (parcial) entity-view — nómina y presupuestos ([bd857b5](https://github.com/Patricoaa/ERPGrafico/commit/bd857b5ec90f127d76f192ce5bd5754554895cd3))
* **hr,sales,purchasing:** oleada A2 entity-view — RR. HH., POS y suscripciones (ADR-0087) ([d1abd90](https://github.com/Patricoaa/ERPGrafico/commit/d1abd90e75b57783afad731bef04f6abc6636180))
* **inventory,settings:** oleada A1 entity-view — 7 maestros de inventario y configuración (ADR-0087) ([beb445b](https://github.com/Patricoaa/ERPGrafico/commit/beb445b00648335ba12e01e899d5da8f7f304333))
* **inventory:** elimina subtabs duplicados de Unidades y Categorías de Medida ([1d953ee](https://github.com/Patricoaa/ERPGrafico/commit/1d953ee09b87772bbbb4f3a7fcb27a2318c0a4cf))
* **inventory:** lote 2a entity-view — capacidades del núcleo + UoM y Productos migrados (ADR-0087) ([150f65c](https://github.com/Patricoaa/ERPGrafico/commit/150f65c5f63512640aac7dcb735d72ef9ce5589b)), closes [#178](https://github.com/Patricoaa/ERPGrafico/issues/178) [#177](https://github.com/Patricoaa/ERPGrafico/issues/177)
* **inventory:** mueve Suscripciones a Compras y Categorías a Configuración ([1d4483a](https://github.com/Patricoaa/ERPGrafico/commit/1d4483a9575997437f00201415efc4cb2bb10e39))
* **inventory:** oleada B3 entity-view — documental de inventario (ADR-0087) ([e15dcb7](https://github.com/Patricoaa/ERPGrafico/commit/e15dcb73da1bde90631771d9a2fe51efd3f02901))
* **nav:** Fase 1 — un tab "Documentos" por módulo (ADR-0090) ([d91d5d9](https://github.com/Patricoaa/ERPGrafico/commit/d91d5d9aa6343cae41f94cf44d5c6cf3eda734bf))
* **nav:** Fase 1+3 — vistas DTE mudadas a Ventas y Compras (ADR-0089) ([836a258](https://github.com/Patricoaa/ERPGrafico/commit/836a2580e30a022c4fda4c836efb1e015965e629))
* **notes:** Fase 2 — desacoplar notes de billing/sales/purchasing y borrar código muerto ([2153368](https://github.com/Patricoaa/ERPGrafico/commit/215336817dbdf4752207bff3bfcc5000ab028bc7))
* **orders:** lote 3a entity-view — líneas de la ficha + despacho + recepción (ADR-0087) ([7ef87d7](https://github.com/Patricoaa/ERPGrafico/commit/7ef87d7a7736eba7e4a29cc5623c2bc67371c0b4))
* **permissions:** Fase 4 — retirar view_dashboard_billing del registro (ADR-0089) ([a5da7ff](https://github.com/Patricoaa/ERPGrafico/commit/a5da7ff12f0b58cbdc33625ffe50adfd9c552c41))
* **production:** Fase 4 — sidebars de WorkOrderWizard como adaptadores de los compartidos ([600fb22](https://github.com/Patricoaa/ERPGrafico/commit/600fb22b342c921bb145527d3d219b87e95b848b))
* **sales,purchasing,billing:** eliminar la purga muerta de OV, OC y factura ([cab4ad7](https://github.com/Patricoaa/ERPGrafico/commit/cab4ad76b9007ae49e1a7373a17c449f191cad81))
* **sales:** Fase 5b — checkout modal sobre GenericWizard ([6c9acf2](https://github.com/Patricoaa/ERPGrafico/commit/6c9acf2f1754b14b12dee581825b225b33be5a05))
* **sales:** lote 2b entity-view — Órdenes de Venta migradas + analítica sobre la lista completa (ADR-0087) ([5ea0bc6](https://github.com/Patricoaa/ERPGrafico/commit/5ea0bc655dc0baeab0882ad849ca38abde6cda30))
* **selectors:** unify trigger primitive + placeholder policy ([3c0c452](https://github.com/Patricoaa/ERPGrafico/commit/3c0c4526a658bc6fad37184b30a16096f05b52c9))
* **settings:** Fase 2 — split de la configuración DTE por lado (ADR-0089) ([a071dc2](https://github.com/Patricoaa/ERPGrafico/commit/a071dc2e1742e5a128c57c43456e2423d5d3ebc6))
* **settings:** oleada B5 entity-view — socios (cierra la oleada B) ([df67665](https://github.com/Patricoaa/ERPGrafico/commit/df6766591ce7bf93b7e37b16cd54bbb99f469887))
* **shared:** alinear la piel de UnifiedSearchBar con entity-view (ADR-0087) ([550e854](https://github.com/Patricoaa/ERPGrafico/commit/550e854c129ab6b702d078c81f1307eb24ea35eb))
* **shared:** lote 1 entity-view — prerrequisitos R1–R5, R7, R8, provider y paridad de URL (ADR-0087) ([b3ae3fa](https://github.com/Patricoaa/ERPGrafico/commit/b3ae3fac381f29f4d41451f02e943a4f8e7ce17b)), closes [#17](https://github.com/Patricoaa/ERPGrafico/issues/17) [#17](https://github.com/Patricoaa/ERPGrafico/issues/17)
* **treasury/tax:** canonize BankStatement, F29Declaration, AccountingPeriod drawers ([3ddfed7](https://github.com/Patricoaa/ERPGrafico/commit/3ddfed72283da4a04b187085e2797d069ef89fe0))
* **treasury:** canonize PaymentDrawer into Sheet + FormDrawer ([c59fadd](https://github.com/Patricoaa/ERPGrafico/commit/c59fadd8b3299853bbcb8ae1ea19c85f9dcbf685))
* **treasury:** oleada A3 entity-view — maestros de tesorería (ADR-0087) ([358eb98](https://github.com/Patricoaa/ERPGrafico/commit/358eb98dec0a8c6b8168c6d9628c4e18ebe49c15))
* **treasury:** oleada C1 entity-view — movimientos, cuentas, cheques y lotes (ADR-0087) ([3612018](https://github.com/Patricoaa/ERPGrafico/commit/361201848ed931227cd2d84eaa29fbf5585510b6))
* **treasury:** quitar bloque duplicado en TreasuryMovementViewSet ([6398871](https://github.com/Patricoaa/ERPGrafico/commit/63988716e0bf4b6df5231e5bb069d2f3169b6f57))
* unificar despachos/devoluciones y mover kardex a ProductInsights ([566cea2](https://github.com/Patricoaa/ERPGrafico/commit/566cea2b10e1907a700542721da74e3e613dcc26))
* **wizard:** Fase 1 — GenericWizard con slots de sidebar, surface inline y handle imperativo ([0e73240](https://github.com/Patricoaa/ERPGrafico/commit/0e732407fac0af1fe74ed970412d3b96df9e8322))
* **wizard:** Fase 3 — migrar UnifiedNoteWizard y PurchaseCheckoutWizard a GenericWizard ([b28e8c8](https://github.com/Patricoaa/ERPGrafico/commit/b28e8c855514c5dbe9c9ac159226ca450d1e0fe2))


### 📚 Documentation

* add ADR-0092, ADR-0093 and component-choice-card contract ([5c6f99c](https://github.com/Patricoaa/ERPGrafico/commit/5c6f99cc7a31cf8750961d36f3b99133072ecc52))
* **adr)+feat(api:** ADR-0090 — Documentos con listas propias + filtros de returns ([2122701](https://github.com/Patricoaa/ERPGrafico/commit/212270154468a5dc3513426a083ee4a588915a3c))
* **adr:** ADR-0089 fin del módulo Facturación — DTE se mudan a Ventas y Compras ([09816ab](https://github.com/Patricoaa/ERPGrafico/commit/09816abfc7869ad6c9d5f36f218070b7abdf9b45))
* **audit:** auditoría de tablas, celdas y cards (fases 0–4) + ADR-0087 Proposed ([e0a1baf](https://github.com/Patricoaa/ERPGrafico/commit/e0a1bafc7b985db90673bc92bd89af6eff3dff23))
* **audit:** marcar B4 completo en PROGRESS.md ([fc5d5a2](https://github.com/Patricoaa/ERPGrafico/commit/fc5d5a243682c50b823fbfb5823d93609ba04e75))
* **audit:** marcar C2 completo — oleada C terminada ([b32b029](https://github.com/Patricoaa/ERPGrafico/commit/b32b0294a05ed090673b36fdd6d831f1deae20a0))
* **audit:** marcar C3 completo en PROGRESS.md ([438eaa5](https://github.com/Patricoaa/ERPGrafico/commit/438eaa57cc1bf30632b7bf3f8041c1729b1a4043))
* **audit:** marcar C4 completo en PROGRESS.md ([d74861f](https://github.com/Patricoaa/ERPGrafico/commit/d74861f0ab5c5f4344aa2577dc298f17d4901a9c))
* **audit:** marcar C5 completo en PROGRESS.md ([5f7255b](https://github.com/Patricoaa/ERPGrafico/commit/5f7255b35dcfe164ca9d3d7c2b33e0575b814ce8))
* **buttons:** ADR-0088 + contrato actualizado — remoción de ActionSlideButton (fase 0) ([c644fbb](https://github.com/Patricoaa/ERPGrafico/commit/c644fbbb8604701f85394b1c729fac97c4851464))
* **buttons:** alinear contratos, tipografía y playbook con Submit/Danger (fase 4) ([6325f63](https://github.com/Patricoaa/ERPGrafico/commit/6325f63a2dc5eed387570ccb8b90d7eaffbf7c94))
* cierre del trabajo de editabilidad documental (ADR-0091) ([35eaa6a](https://github.com/Patricoaa/ERPGrafico/commit/35eaa6a16bc937743aa0ec61c6b00a2baed13520))
* **contract:** Fase 5 — module-layout-navigation refleja ADR-0089 ([17d99c2](https://github.com/Patricoaa/ERPGrafico/commit/17d99c28295be1ab9baaf2da1fa5c8cc6bae8b7f))
* **entity-view:** Puerta D de la oleada B — decisiones ([2c998c4](https://github.com/Patricoaa/ERPGrafico/commit/2c998c406237eb58bf18ece56cdb82407bd08627))
* evaluación de editabilidad documental + ADR-0091 inmutabilidad económica ([d95d174](https://github.com/Patricoaa/ERPGrafico/commit/d95d1743ca80341d7125cdde0b8f46b7b68c7c99))
* **shared:** fase 6 entity-view — especificación, contrato y guardas (ADR-0087) ([15ef352](https://github.com/Patricoaa/ERPGrafico/commit/15ef352585c328cb2a69ba733f5b7aaee34467e0)), closes [#6](https://github.com/Patricoaa/ERPGrafico/issues/6) [#13](https://github.com/Patricoaa/ERPGrafico/issues/13) [#14](https://github.com/Patricoaa/ERPGrafico/issues/14)
* update ADR index and contracts for ProductGridPicker refactor ([345e350](https://github.com/Patricoaa/ERPGrafico/commit/345e35029364f4a814f3acea81b2e238f33c9afc))
* **wizard:** Fase 6 — documentar GenericWizard v2 y los sidebars compartidos ([e8f23f3](https://github.com/Patricoaa/ERPGrafico/commit/e8f23f3bdfbadd30fe1c4ea586c0acaa30f6a567))


### 🐛 Bug Fixes

* **accounting/closures:** use canonical Collection loading skeleton ([d4f9c3e](https://github.com/Patricoaa/ERPGrafico/commit/d4f9c3e89ecf4d008339c21d8846a968fe44fd03))
* **accounting:** AccountDrawer - corregir modo edición y añadir tab Libro Mayor ([d6f0186](https://github.com/Patricoaa/ERPGrafico/commit/d6f0186106482e4f70ff7cec3bf10ff53bac9d30))
* **accounting:** journal entry drawer side=left + fix ledger table height ([1f57345](https://github.com/Patricoaa/ERPGrafico/commit/1f573452cf574d8ce738599031c8919e1685c15f))
* **accounting:** move layout wrapper outside SkeletonShell to fix table height ([16cb5ba](https://github.com/Patricoaa/ERPGrafico/commit/16cb5ba9932cd358070ade26533549dbf519886a))
* **accounting:** N+1 en el listado de cuentas contables ([10c85bd](https://github.com/Patricoaa/ERPGrafico/commit/10c85bdb5e7101a0fe37ee6815f8bebe320ffee8))
* adjust SelectionRing sizes to match original Checkbox (h-4 w-4 for sm) ([068b696](https://github.com/Patricoaa/ERPGrafico/commit/068b696503489f083e9ad05db7e639f6d10ee94f))
* bulk actions use hidden instead of disabled for mutually exclusive actions ([cd9d78e](https://github.com/Patricoaa/ERPGrafico/commit/cd9d78ed068c54c2f8304d0f7d5db2a22378757f))
* **data-table:** correct double-border, add overflow-hidden, normalize embedded border ([6bac724](https://github.com/Patricoaa/ERPGrafico/commit/6bac72458e0452df0d329cfb01a0aa468c790318))
* detector regex for arbitrary height (h-[1.5rem] with units)\n\n- ARBITRARY_HEIGHT regex now matches h-[1.5rem], h-[34px], max-h-[200px], etc.\n- Baseline updated: 3 -> 29 entries (now includes EmployeeDrawer, CategoryDrawer, UoMDrawer, ProductSubscriptionTab, TerminalBatchSelectionModal, DocumentAttachmentDropzone, LabeledCheckbox, LabeledSwitch)\n- EmployeeDrawer: 5 R2 violations caught (Días Mensuales, Horas/Sem, and 3 more inputs with font-black h-[1.5rem])\n\nAll 43 tests pass (37 typography + 6 notched-field). ([7631256](https://github.com/Patricoaa/ERPGrafico/commit/7631256458b5973e68b4f3b94228c0a7cb2a2c17))
* **entity-view:** M5 post-review fixes para oleada D + docs Wave D completa ([059eaa0](https://github.com/Patricoaa/ERPGrafico/commit/059eaa0c7a59d46c8245fea53b88064feff3811c))
* export EMPTY_SALES_ANALYTICS y useSaleOrderAnalytics desde sales/index.ts ([abfbeeb](https://github.com/Patricoaa/ERPGrafico/commit/abfbeeb62b077767ab95e6fe4b6993a4c76ad112))
* **finance/accounting:** ledger table height + drilldown journal entry ([6684881](https://github.com/Patricoaa/ERPGrafico/commit/668488156d2fb5864af0d95b0ae6c01367cac5c8))
* **finance:** add drillback to journal entry & fix ledger scroll in AccountDrawer ([2968690](https://github.com/Patricoaa/ERPGrafico/commit/296869048776304008f729529a25d1ec2446c3d1))
* **finance:** fix JSX fragment parsing error in AccountDrawer ledger ([267ef00](https://github.com/Patricoaa/ERPGrafico/commit/267ef00f992b711fd13efc06f5faf42ca46e5768))
* **finance:** ledger table height matching LedgerDrawer pattern ([4c9b7d0](https://github.com/Patricoaa/ERPGrafico/commit/4c9b7d0a3b515be7b5d32b5beae0c4a98ad06448))
* **form:** finish Labeled* migration left broken by d919808b4/3e1114377 ([daf4e9e](https://github.com/Patricoaa/ERPGrafico/commit/daf4e9ecf6da431936be0229d565bcd3b4f38ba5))
* **form:** migrate antipatterns to canonical notched-field components ([d919808](https://github.com/Patricoaa/ERPGrafico/commit/d919808b406db24b3bb8ca81667afc51b510002e))
* **form:** replace ad-hoc notched-field with LabeledInput for read-only display fields ([3e11143](https://github.com/Patricoaa/ERPGrafico/commit/3e1114377d835592d03fbc0471ff27b1c9216beb))
* **hr:** TC-066 — eliminar búsqueda por display_id y fijar employee_name en SalaryAdvance ([bdfbaaa](https://github.com/Patricoaa/ERPGrafico/commit/bdfbaaa3030e6699855e56e691060ed416390a03))
* **inventory:** add [@transaction](https://github.com/transaction).atomic to stock recalculation methods ([114dab1](https://github.com/Patricoaa/ERPGrafico/commit/114dab1ccd56edccc77e384ee3e1c7c265ffdc38))
* **master:** resolve treasury/views.py conflict from origin/master merge ([7161a80](https://github.com/Patricoaa/ERPGrafico/commit/7161a8021bf358096aad6ae670f8446367b242cd))
* **purchasing:** lote 2c entity-view — correcciones del code-review + cierre (ADR-0087) ([b04d392](https://github.com/Patricoaa/ERPGrafico/commit/b04d3927ee761e0dcb91668c2dfbb595c2ff8e2e))
* **registry:** [#178](https://github.com/Patricoaa/ERPGrafico/issues/178) — corregir las 20 listUrl rotas en entity-registry ([59fa4b6](https://github.com/Patricoaa/ERPGrafico/commit/59fa4b601d0c704a3cf20bec21c1a63172b4da66))
* restore flex-col chain for full-height tables in Collection views ([81ab569](https://github.com/Patricoaa/ERPGrafico/commit/81ab569c1a053a1835b4cef75ccbc09e382a83ff))
* **sales:** Fase 5a — restaurar la navegación del checkout en modal ([d3e1548](https://github.com/Patricoaa/ERPGrafico/commit/d3e1548df3095d0af09fb4796e9bb13c35ec8751))
* **settings/estructura:** reduce preview example size in format preview ([f2527a0](https://github.com/Patricoaa/ERPGrafico/commit/f2527a06778cb781aee344f8a4d741d3107474ff))
* **shared:** entity-view — registrar los core kinds al evaluar el módulo, no llamando al barrel ([3e7e9eb](https://github.com/Patricoaa/ERPGrafico/commit/3e7e9eb577d0c37cec6680c50a10794aa4795189))
* **shared:** entity-view ocupa todo el alto con scroll interno en tabla y cards ([ff25775](https://github.com/Patricoaa/ERPGrafico/commit/ff25775da43d8498bb62005a6daefbe8360374d6)), closes [#179](https://github.com/Patricoaa/ERPGrafico/issues/179)
* **shared:** las tablas de entity-view caben en el ancho disponible sin scroll horizontal ([f79f93b](https://github.com/Patricoaa/ERPGrafico/commit/f79f93bb91e2b78e7588e9d0de2d2453eab6ccd9))
* **sidebar:** make utility nav (Buscar/Bandeja) fixed like quick actions (POS/Calculadora) ([c2da5df](https://github.com/Patricoaa/ERPGrafico/commit/c2da5dfbda8e4328aef456f9a16f709f5de44f72))
* **tax,seed:** cálculo F29 con facturas en borrador y cierre de períodos del demo ([9a45359](https://github.com/Patricoaa/ERPGrafico/commit/9a453598cb87e451c82f95321b0e67d8599d2fa2))
* **tax:** AccountingPeriodViewSet select_related closed_by and tax_period ([e7bf3e7](https://github.com/Patricoaa/ERPGrafico/commit/e7bf3e70f8b76afcddb35ff63d33e9f0099a202b))
* **treasury,tax:** contracuenta correcta en pagos de RRHH y F29 ([7d8874f](https://github.com/Patricoaa/ERPGrafico/commit/7d8874f05ec9298a327e1a14cde2d115141f69c0))
* **treasury:** cerrar docstring huérfano en views.py que rompía el parseo ([2056d88](https://github.com/Patricoaa/ERPGrafico/commit/2056d88daa9f1eaa5766fcbf88ca6468017b2256))
* **treasury:** journal entries created as DRAFT for bank reconciliation ([4c695f5](https://github.com/Patricoaa/ERPGrafico/commit/4c695f5fa6a11bd5bddc2cea42eb02d927c4dfa7))
* **treasury:** ocultar 'Crédito Asignado' en operaciones de egreso + estado vacío sin métodos ([dcfab13](https://github.com/Patricoaa/ERPGrafico/commit/dcfab13f54f6b8666b42f7e63b4c4e952594f032))
* **treasury:** oleada C1 — hallazgos de /simplify y /code-review (ADR-0087) ([7247af1](https://github.com/Patricoaa/ERPGrafico/commit/7247af1ccd5f8a082c13d309f289f632ae80f52b))
* **treasury:** QA Phase 4 — guard roto (500) + destroy duplicado en TreasuryAccount ([7cfe2bd](https://github.com/Patricoaa/ERPGrafico/commit/7cfe2bd25e434ffbcbdc4ecb749b81b5cb2b901e))
* **treasury:** TC-067 — exponer supported_payment_method_types en el serializer ([5d8bfd2](https://github.com/Patricoaa/ERPGrafico/commit/5d8bfd222e7a23f89e70092315510b3d95437233))

### [0.3.24](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.23...v0.3.24) (2026-10-17)


### 🚀 Maintenance

* **documents:** M6 — retiro del GFK allocated_to y StockMove.related_documents; deprecación de formatos legacy ([34039ae](https://github.com/Patricoaa/ERPGrafico/commit/34039ae643a9050e3e8adf5d4ba8a7e8977f1011))


### 📚 Documentation

* **audit:** auditoría del sistema documental, decisiones D1–D6 ([de83349](https://github.com/Patricoaa/ERPGrafico/commit/de8334987f6abe978e55e4e033d59436f438c836))
* **audit:** backfill de líneas aplicado; decisión de pagos ([8662220](https://github.com/Patricoaa/ERPGrafico/commit/86622200e58ad9dd0daeb2e855b18d417acad3ae))
* **audit:** dev server re-sembrado con el seed actualizado ([b0f83b5](https://github.com/Patricoaa/ERPGrafico/commit/b0f83b58df8c7d3b5651b31bc921ccb60bd58d22))
* **audit:** estado de GAP-04 tras M4d ([fa8d891](https://github.com/Patricoaa/ERPGrafico/commit/fa8d8911f8fd48f22120b920c9b3fdd77208e40f))
* **audit:** plan de la etapa UI — ficha documental y retiro del Order Hub ([888cd3a](https://github.com/Patricoaa/ERPGrafico/commit/888cd3ab8da3191d94fc474d9d1a39274e31db4e))
* **documents:** U0 — ADR-0083 ficha documental reemplaza el Order Hub; contrato component-document-sheet y área (domain) en DocumentRef ([f6efc20](https://github.com/Patricoaa/ERPGrafico/commit/f6efc20b1d04cc83923d1b00bfdf4ed20cdb9a59))


### ⚙️ Refactors

* **purchasing:** documentos de compra crean StockMove directo (ADR-0085 Fase 2.2) ([410f726](https://github.com/Patricoaa/ERPGrafico/commit/410f72640ae5f435ebab864f408bca0de2fbe8c0))
* **sales:** devoluciones/NC crean StockMove directo (ADR-0085 Fase 2.3) ([5484f22](https://github.com/Patricoaa/ERPGrafico/commit/5484f22f603014b9c7d51ca2f95bb3ae028a90ad))
* **sales:** el despacho es dueño de sus StockMove; anulación revierte todos los movimientos (ADR-0085) ([ca5cbfb](https://github.com/Patricoaa/ERPGrafico/commit/ca5cbfb8b63a4db4348b0dcc3213c2ff01d3789d))


### 🐛 Bug Fixes

* **accounting:** evitar crash al abrir cuentas raíz sin padre ([40d47ec](https://github.com/Patricoaa/ERPGrafico/commit/40d47ec591605a2f8667951aec0d80a26d0672eb))
* **audit:** corrige espaciado colapsado y rediseña lista de cambios en ActivitySidebar ([76ae303](https://github.com/Patricoaa/ERPGrafico/commit/76ae303cc52d93813e32f264acbc4ad6bca0c327))
* **demo:** track_inventory=False explícito en productos SERVICE/SUBSCRIPTION del seed ([07b6c9e](https://github.com/Patricoaa/ERPGrafico/commit/07b6c9edef5b5b70cc5dee493f2031bbea94d2d9))
* **documents:** ciclo con fuente única para tarjeta y ficha (folio pendiente) e intención de etapa; evaluación de la máquina de estados ([79e16be](https://github.com/Patricoaa/ERPGrafico/commit/79e16be00afea359895160dee74689e3580b32f0))
* **documents:** drillback en fichas documentales + IDs sin zero-padding + relaciones OV→InventoryDocument ([0c76bd7](https://github.com/Patricoaa/ERPGrafico/commit/0c76bd75fed16f4a4113a1a58279e4fd3c411a2e))
* **documents:** elimina zero-padding de display_id en todos los modelos con SequenceService ([13253ea](https://github.com/Patricoaa/ERPGrafico/commit/13253ea51f1e23b43c74d768b505ea39ef2c5764))
* **documents:** elimina zero-padding de JournalEntry.display_id + ignora .playwright-cli/ ([e986d6d](https://github.com/Patricoaa/ERPGrafico/commit/e986d6d8e291293852d92e32ec9038bb60d7df24))
* **documents:** M0 hotfix — recepciones del Hub, drawers logísticos, pagado único, Invoice.order ([868c2ad](https://github.com/Patricoaa/ERPGrafico/commit/868c2adb3b1e6ff0fede143d61084326f03c3dd6))
* **documents:** M1 integridad — StockMove↔documento, cumplimiento de despacho, comandos de auditoría y backfill ([1f814e9](https://github.com/Patricoaa/ERPGrafico/commit/1f814e95116975007d2cd59f1eb3c137cd41fb30))
* **documents:** OT enlazable en la tabla de productos y factura en borrador deja vacío el paso de facturación ([933b3ce](https://github.com/Patricoaa/ERPGrafico/commit/933b3ce766240eaf29343457dd24d4174899233e))
* **documents:** piloto U2 — orden de columnas de productos, subtotales y precios netos en la OV, detalle de relaciones solo en contactos y tesorería ([b03c40f](https://github.com/Patricoaa/ERPGrafico/commit/b03c40f1771dd9a01b5cd01cfe06517ba4b01fcf))
* **documents:** ref de navegación omite campos presentacionales (evita N+1) (ADR-0086) ([14a54e9](https://github.com/Patricoaa/ERPGrafico/commit/14a54e9fc4f0c7390c8c95772e59f83afc81de31))
* **drillback:** fichas documentales abren en pila de entidades desde todas las vistas ([aa78d77](https://github.com/Patricoaa/ERPGrafico/commit/aa78d778c9b143669753b67f2a8d4dfd03f2c5c2))
* **frontend:** reconciliar escala tipográfica con el shell y añadir enforcement (ADR-0082) ([9d276f1](https://github.com/Patricoaa/ERPGrafico/commit/9d276f144b2bb39b93b6943d2709e6b971257d94))
* **frontend:** redireccionamiento por permisos, capa de error y componentes UI ([0980fff](https://github.com/Patricoaa/ERPGrafico/commit/0980fff1e63c40935f1c9dde0bb252b42c21c761))
* **inventory:** elimina status_display del print template de InventoryDocumentDrawer ([496e485](https://github.com/Patricoaa/ERPGrafico/commit/496e48521356cce100b1c9ab6732653705aeb006))
* **inventory:** evitar StockMoves para productos sin control de stock ([4fbdbe0](https://github.com/Patricoaa/ERPGrafico/commit/4fbdbe00b72a7273366f38879558b646433e9c5d))
* **purchasing:** elimina guard de ubicaciones sin uso al anular recepción (ADR-0085) ([29c8867](https://github.com/Patricoaa/ERPGrafico/commit/29c8867eab6280a3eed01a0a7e63d98c53a09225))
* **sales:** confirm_delivery usa get_or_create para ubicaciones INTERNO/CLIENTE ([4a8ca1b](https://github.com/Patricoaa/ERPGrafico/commit/4a8ca1bcecf5a3ab8f1836cda56f0516139dbd5f))
* **search:** búsqueda global fallaba en PostgreSQL (tsvector = tsquery) ([fa24ba0](https://github.com/Patricoaa/ERPGrafico/commit/fa24ba015d537d511c7804bff838e574237099f6))
* **seed:** seed usa servicios para facturar y genera escenarios documentales; FOR UPDATE en PostgreSQL ([76e7556](https://github.com/Patricoaa/ERPGrafico/commit/76e75563102da2ed02eacaa09fde64ad9cfe207f))
* **treasury:** INT-15 anular pago con devolución no duplica el efecto en caja ([5e16594](https://github.com/Patricoaa/ERPGrafico/commit/5e16594299a6c3988877167431d8981ff67d4544))
* **treasury:** INT-16 traspasos internos — método eliminado e Idempotency-Key faltante ([ebebd25](https://github.com/Patricoaa/ERPGrafico/commit/ebebd25388e1b6bb2ad4a29acba8bc7480306bd1))
* **treasury:** M4d — regla única de reparto de pagos, sin doble conteo (GAP-04 b/c) ([be3e6f7](https://github.com/Patricoaa/ERPGrafico/commit/be3e6f70c2ff1c43ec1449b0c31acdff942ab6c3))
* **treasury:** movimiento de tesorería — acciones del kebab, rowActions y drillback ([7cb64e2](https://github.com/Patricoaa/ERPGrafico/commit/7cb64e2ee349b6133323a43d89e1a6353f77913b))


### ✨ Features

* **audit:** extrae history-display, compacta tipografía/espaciado en ActivitySidebar y amplía traducción de campos ([7c58581](https://github.com/Patricoaa/ERPGrafico/commit/7c585818b7675e9fb035500301798305782e1ca6))
* **audit:** historial de actividad para cheque, lote terminal y distribución de resultados ([b6c32ac](https://github.com/Patricoaa/ERPGrafico/commit/b6c32ac4def719a10c5815597a7343855e667fb0))
* **billing:** M4a — facturas con líneas propias, quantity_invoiced e invoicing_status (ADR-0081) ([16ff612](https://github.com/Patricoaa/ERPGrafico/commit/16ff6120c1c15174cc9f7d6e71f5bb2bf5cefe47))
* **billing:** M4b — facturación parcial y multi-orden por cantidad (ADR-0081) ([5b233d8](https://github.com/Patricoaa/ERPGrafico/commit/5b233d8baacc289cf456051747a305eca51af823))
* **billing:** M4c — notas sobre líneas de factura (GAP-14) y facturación por entregas en el Hub ([a09f3ac](https://github.com/Patricoaa/ERPGrafico/commit/a09f3acd3bd03c304f789b7a9862e4a277a2655b))
* **documents:** CheckSerializer expone sale_order_document y frontend usa DocumentRef ([3e9c98f](https://github.com/Patricoaa/ERPGrafico/commit/3e9c98ff7745d31f0890ea4450669bb296f8c96f))
* **documents:** drilldown documental navega a la ruta canónica del destino (ADR-0086) ([ff33c27](https://github.com/Patricoaa/ERPGrafico/commit/ff33c27c3c9f8bb49afb44feba2d0996983a8b52))
* **documents:** fichas documentales — relaciones, acciones y kebab funcionales ([3f3a236](https://github.com/Patricoaa/ERPGrafico/commit/3f3a2360eebdfd0f43615a7e3fe6768cf7880a15))
* **documents:** identidad de fila de OV en tablas de crédito (ADR-0086) ([e757521](https://github.com/Patricoaa/ERPGrafico/commit/e7575215ac1ede1edd4aec75a0112514db7f2f4d))
* **documents:** InventoryDocument y WorkOrder exponen DocumentRef de su origen (ADR-0086) ([27d6c1a](https://github.com/Patricoaa/ERPGrafico/commit/27d6c1a68c69cdff2528adf8b56d7da0a18f13f0))
* **documents:** InvoiceSerializer expone origin_document y la ficha navega al origen (ADR-0086) ([d724fba](https://github.com/Patricoaa/ERPGrafico/commit/d724fba0abe2f9eca05d1cad78f08a2c8482c8f3))
* **documents:** M2 — ADR-0080, DocumentRef, servicio de relaciones y resolvedor /d/{label}/{id} ([6729d5c](https://github.com/Patricoaa/ERPGrafico/commit/6729d5cc23565efe32a2cb49beed8683b74cbdfb))
* **documents:** M3 — ficha común, documentos relacionados, pila con volver y OV/OC al Hub ([8f12f59](https://github.com/Patricoaa/ERPGrafico/commit/8f12f5933ce5490b424ad4b0b114502b8061f7f2))
* **documents:** M5 — relaciones en todos los módulos, rutas canónicas (GAP-08) y un solo registro de fichas (GAP-12) ([21d90db](https://github.com/Patricoaa/ERPGrafico/commit/21d90db88d575f6a5edd85d7e6793b7225e9a66c))
* **documents:** piloto U2 — contexto en una fila, subtotal al final, botón de acciones integrado y filas de relaciones como enlace único con icono ([55ac822](https://github.com/Patricoaa/ERPGrafico/commit/55ac822d20d5c6f2fda6862d8f676b93c5dec65a))
* **documents:** piloto U2 refinado — menú de acciones en cabecera, Resumen con productos y totales, relaciones con contactos, asientos e info por documento ([d03d0ae](https://github.com/Patricoaa/ERPGrafico/commit/d03d0ae08ca063556ef7b6ceb38372342a501111))
* **documents:** U1–U2 — ficha documental (tabs, ciclo, acciones, relaciones) y piloto en la OV ([d0295c2](https://github.com/Patricoaa/ERPGrafico/commit/d0295c2d0d0c021d3ab2cc2c1c40896bd6e1e354))
* **documents:** U3 — ficha documental de OC y de factura/nota; las listas abren fichas en lugar del Hub ([e16dac5](https://github.com/Patricoaa/ERPGrafico/commit/e16dac5a925a027453acbdedc3a6210b5e843222))
* **documents:** U4 — todos los puntos de entrada abren fichas documentales; ningún flujo abre el Order Hub ([461a669](https://github.com/Patricoaa/ERPGrafico/commit/461a669f7191f46bc2bce9dfc5b2a5c668167497))
* **documents:** U5 — DocumentSheet genérico y migración del resto de fichas documentales ([c65fe3a](https://github.com/Patricoaa/ERPGrafico/commit/c65fe3a5d4f11b0103ea45f08b13f8581c58566a))
* **documents:** U6 — retiro del Order Hub y de los formatos legacy de relaciones ([b9821f0](https://github.com/Patricoaa/ERPGrafico/commit/b9821f0fecf9e6849d037fd49b0a279eb8174485))
* **inventory:** canoniza el folio del documento de inventario como INV-{id} ([d771448](https://github.com/Patricoaa/ERPGrafico/commit/d771448b72eb78e173234849cacd32e3bef5cf7b))
* **states:** ADR-0084 — estado del documento desacoplado del pago (un campo por eje) ([be715a3](https://github.com/Patricoaa/ERPGrafico/commit/be715a38cd066bcf5cc446141c73a8bb0d64fb4e))
* **treasury:** acciones contextuales de factura en movimiento de tesorería ([f5a7d1b](https://github.com/Patricoaa/ERPGrafico/commit/f5a7d1b34cc66c1bb2eaea2fc59bad8b8b63c370))
* **ux:** centraliza conceptos de dominio (LdM/OT/OV) y acciones de cabecera de ficha ([15aa6b8](https://github.com/Patricoaa/ERPGrafico/commit/15aa6b858ae614feb06ffe7b7386fd417340a9d5))

### [0.3.23](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.22...v0.3.23) (2026-10-14)


### 🐛 Bug Fixes

* **sidebar:** radius audit, center module label, move POS/Calc to sidebar footer ([a412326](https://github.com/Patricoaa/ERPGrafico/commit/a4123262c16259d947a1904c162e13b64a1ec30b))

### [0.3.22](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.21...v0.3.22) (2026-10-14)


### 🐛 Bug Fixes

* **datatable:** sort tri-state, accent-visible, select-all indeterminate ([0c537ff](https://github.com/Patricoaa/ERPGrafico/commit/0c537ff48bb70b8299398e125db2f4706cfaed72))

### [0.3.21](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.20...v0.3.21) (2026-10-14)


### ⚙️ Refactors

* **hooks:** migrate 185 staleTime literals to staleTime.* constants ([edfb3f7](https://github.com/Patricoaa/ERPGrafico/commit/edfb3f734f524fbca4c445ddb0eb7a5382d67017))

### [0.3.20](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.19...v0.3.20) (2026-10-14)


### 🐛 Bug Fixes

* **contracts+code:** third-round audit fixes — contract drift and hook API alignment ([e40b412](https://github.com/Patricoaa/ERPGrafico/commit/e40b412b7fca325686fd51354a024b0a5d4ac2c6))

### [0.3.19](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.18...v0.3.19) (2026-10-14)


### 📚 Documentation

* second-round audit — archive, consolidate, and clarify doc set ([58d1bb3](https://github.com/Patricoaa/ERPGrafico/commit/58d1bb32e0b569b7d0342da6da1b913a74e65db2))

### [0.3.18](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.17...v0.3.18) (2026-10-14)


### 📚 Documentation

* fix contradictions and remove aspirational content from agent docs ([7d65b81](https://github.com/Patricoaa/ERPGrafico/commit/7d65b81c4e1def5dbe5489b0afa1cbb4ee2ca021))

### [0.3.17](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.16...v0.3.17) (2026-10-14)


### ⚙️ Refactors

* **frontend:** move module label to panel header above utility nav ([8a07a2b](https://github.com/Patricoaa/ERPGrafico/commit/8a07a2b3244703ed6d9ef70b71f7a51b10a982f3))

### [0.3.16](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.15...v0.3.16) (2026-10-14)


### ⚙️ Refactors

* **frontend:** center rail icons vertically; dynamic root redirect ([40ea424](https://github.com/Patricoaa/ERPGrafico/commit/40ea424ba0806718e68b5a8e6904229489c2a72c))

### [0.3.15](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.14...v0.3.15) (2026-10-14)


### ⚙️ Refactors

* **frontend:** remove Inicio module; add module name label to panel ([801a3ed](https://github.com/Patricoaa/ERPGrafico/commit/801a3edc9741a80ed82d75268f24faf89dda13b2))

### [0.3.14](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.13...v0.3.14) (2026-10-14)


### ✨ Features

* **frontend:** sidebar ERPNext v16 — two-column nav (ADR-0079) ([bfe18c1](https://github.com/Patricoaa/ERPGrafico/commit/bfe18c12297649a3b4e2e3e3a50380c54fc07078))

### [0.3.13](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.12...v0.3.13) (2026-10-12)


### ⚙️ Refactors

* **frontend:** unify table header/density/hover tokens (design review track B) ([41ffabf](https://github.com/Patricoaa/ERPGrafico/commit/41ffabf18bfaa666749ccd79483f7ab0ba58061d))


### 📚 Documentation

* **frontend:** design review track B — decisions applied ([6037092](https://github.com/Patricoaa/ERPGrafico/commit/6037092461a10e972d39d5d1dc3ba241d99e2e0a))

### [0.3.12](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.11...v0.3.12) (2026-10-10)


### ⚙️ Refactors

* **frontend:** datatable a11y + drop entrance animations (design review track A) ([8443e51](https://github.com/Patricoaa/ERPGrafico/commit/8443e5192767622ed660c1be8e328d3bd2929155))


### 📚 Documentation

* **frontend:** datatable/cards design review report ([6120cdc](https://github.com/Patricoaa/ERPGrafico/commit/6120cdcd66e7e7397656cfdba6e178197f5020f7))

### [0.3.11](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.10...v0.3.11) (2026-10-10)


### ✨ Features

* **frontend:** animate-always blobatars, chrome-free containers, username seed ([d335b12](https://github.com/Patricoaa/ERPGrafico/commit/d335b128042a51b21e57841884c3667c737558e6))

### [0.3.10](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.9...v0.3.10) (2026-10-10)


### 🐛 Bug Fixes

* **frontend:** blobatar container invisible + full-bleed fill ([55977f0](https://github.com/Patricoaa/ERPGrafico/commit/55977f03d7c8ac974af6ef405591da307106bd5e))

### [0.3.9](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.8...v0.3.9) (2026-10-10)


### ✨ Features

* **frontend:** blobatar avatars for people and contact cards ([fc5fe10](https://github.com/Patricoaa/ERPGrafico/commit/fc5fe10bc3bddb3a521d406399865bb94172b00e))

### [0.3.8](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.7...v0.3.8) (2026-10-10)


### ⚙️ Refactors

* **frontend:** F4 design-system audit consolidation (T1-T9) ([07ea3af](https://github.com/Patricoaa/ERPGrafico/commit/07ea3afa12d4e3acaaaee316bb3634461c548cb4))


### 📚 Documentation

* **architecture:** F4 audit findings T4-T9 + ADRs 0073-0078 ([9bea7c5](https://github.com/Patricoaa/ERPGrafico/commit/9bea7c5b57eb8bc213dfdd5dc0d25dab8aac27f2))

### [0.3.7](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.6...v0.3.7) (2026-10-09)


### 📚 Documentation

* **dev-server:** document always-available remote dev server ([ab08f08](https://github.com/Patricoaa/ERPGrafico/commit/ab08f089ad74c5ae65fbf1f2d77524f529c1e706))


### ⚙️ Refactors

* **backend:** unambiguous import regrouping + ADR-0022 list-url source of truth (P1.4b) ([55b5ab1](https://github.com/Patricoaa/ERPGrafico/commit/55b5ab1149b17c078ab7ee12fb6d4317a499ad61))
* **frontend:** no-unsafe-* ratchet to error + contract test (P1.6) ([a4a9bf2](https://github.com/Patricoaa/ERPGrafico/commit/a4a9bf2e23fb550fe6efd9436a0d4dd0c86cc893))

### [0.3.6](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.5...v0.3.6) (2026-10-09)


### 🧪 Testing

* reorganize backend tests into packages, keep debug scripts ([6c1530c](https://github.com/Patricoaa/ERPGrafico/commit/6c1530c4f63cd84ca25beaf1b7f41085471007b6))


### 🐛 Bug Fixes

* **treasury:** allow automatic reverses, provision card_number ([58f851c](https://github.com/Patricoaa/ERPGrafico/commit/58f851c56b1fdaffbdd9cb5483f21f3aac77bb73))


### 📚 Documentation

* add UI design system audit + health stack ([d8a30a7](https://github.com/Patricoaa/ERPGrafico/commit/d8a30a751d49afadafcc62937192eafddc37b7b2))
* **audit:** eng review — resoluciones y veredicto (ENG CLEARED) ([90a4be4](https://github.com/Patricoaa/ERPGrafico/commit/90a4be442d1ed3b1faaaca67accb0c8b469e85be))
* **audit:** journey step/tap baselines (T10) ([e76e9ee](https://github.com/Patricoaa/ERPGrafico/commit/e76e9ee87a5974b000e8ff4429237e632b7bf745))


### ⚙️ Refactors

* **accounting:** ledger ink carve-out (ADR-0071) + semantic-ink guard (T3) ([64e5a85](https://github.com/Patricoaa/ERPGrafico/commit/64e5a85105b7a2ffdb46ecdcd41f98e21757038b))
* **motion:** migrate inline animate-in to FadeIn + animate-in guard (T2) ([135d22d](https://github.com/Patricoaa/ERPGrafico/commit/135d22dedca368c3d07950b654787f374e358066))
* **pos:** impeccable 6-pass UI refinement — semantic action colors, a11y, typeset, clarify, scan feedback, inline errors ([878ecf1](https://github.com/Patricoaa/ERPGrafico/commit/878ecf1ae5b5093542f0f848b14851b34ab75abc))
* **shared:** remove dead exports (ADR-0072) (T1) ([4d9bb99](https://github.com/Patricoaa/ERPGrafico/commit/4d9bb99cbd2d2b33817c806d1506b812850771c2))

### [0.3.5](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.4...v0.3.5) (2026-08-14)


### ⚡ Performance

* remediación Big O P2 — tasks batch, signals guard, N+1 (sales/purchasing/production) ([#174](https://github.com/Patricoaa/ERPGrafico/issues/174)) ([161b4c7](https://github.com/Patricoaa/ERPGrafico/commit/161b4c7dd9a7ba71e1b9a35c2be4cfe40f8cbc20))

### [0.3.4](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.3...v0.3.4) (2026-08-14)


### ⚡ Performance

* **accounting:** aggregate PL balances and budget reports in one query (P1-10) ([dd1e23c](https://github.com/Patricoaa/ERPGrafico/commit/dd1e23cb8eb208a4b1c0933fb3ddbe2309d1821f))
* **accounting:** bound account ledger with window-function running balance (P1-7) ([2b2db32](https://github.com/Patricoaa/ERPGrafico/commit/2b2db32db4941a56c10da95404f37ebd5429af98))
* **contacts:** bound credit ledger, partner metrics in one query (P1-8) ([155000a](https://github.com/Patricoaa/ERPGrafico/commit/155000ac8bf81241e3a71bb796f24c1782cb661d))
* **contacts:** kill N+1 in aging reports and credit portfolio (P1-5) ([f9d5fba](https://github.com/Patricoaa/ERPGrafico/commit/f9d5fba1f02c676f9a63e1d2cac2d47d5ffca6cd))
* **finances:** single-pass account tree with pre-aggregated balances (P1-6) ([6243905](https://github.com/Patricoaa/ERPGrafico/commit/62439056c15c586742d8931a500077f4eb58712e))
* **hr:** flatten proforma payroll generation to O(1) round-trips (P1-12) ([8f6bd81](https://github.com/Patricoaa/ERPGrafico/commit/8f6bd81452537779317e086c51c5d6c7acd7d5f4))
* **inventory:** bulk stock report and availability check in O(1) queries (P1-11) ([544a534](https://github.com/Patricoaa/ERPGrafico/commit/544a534688b893a3dc50e32136f647b41b82ddf1))
* **treasury:** cap cash flows in SQL, aggregate overview balance, prefetch reconciliation groups (P1-9) ([b8d4f92](https://github.com/Patricoaa/ERPGrafico/commit/b8d4f9241b3dadc25f9ef7b490ec6dd979c1e46c))


### 📚 Documentation

* **quality:** refresh complexity-map veredicto, §2.3 y P1 status tras P1-7..P1-12 ([77939d2](https://github.com/Patricoaa/ERPGrafico/commit/77939d2a9dabad5db10b11ba28234696c8d003d2))


### 🐛 Bug Fixes

* **tax:** paginate and flatten F29 declaration documents (P1-4) ([f5c82a4](https://github.com/Patricoaa/ERPGrafico/commit/f5c82a4a76deed05e42c358d36b64909c5f3aa71))
* **tests:** scope get_cash_pool_accounts mock to treasury/core tests ([a25dd74](https://github.com/Patricoaa/ERPGrafico/commit/a25dd746e36de7e20abbe73e39317b43d571e9a1))

### [0.3.3](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.2...v0.3.3) (2026-08-14)


### 🐛 Bug Fixes

* **frontend:** P0 correctness from Big O audit ([3979eff](https://github.com/Patricoaa/ERPGrafico/commit/3979eff8bd79fa653db80050bfff116c595e8f07))

### [0.3.2](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.1...v0.3.2) (2026-08-14)


### 🚀 Maintenance

* add gstack skill routing rules to CLAUDE.md ([8d1e665](https://github.com/Patricoaa/ERPGrafico/commit/8d1e66574618bd5177401c6b0b4a915a85c6cf3e))


### 📚 Documentation

* **quality:** add Big O complexity map (issue [#161](https://github.com/Patricoaa/ERPGrafico/issues/161) audit) ([03f36ed](https://github.com/Patricoaa/ERPGrafico/commit/03f36ed7c2fc99ded6a892a99e97108475830575))
* **quality:** fix dead design reference and P0-P3 count in complexity map ([560d735](https://github.com/Patricoaa/ERPGrafico/commit/560d7356dbdcd5fd6c674380229f0e1c83671c24))

### [0.3.1](https://github.com/Patricoaa/ERPGrafico/compare/v0.3.0...v0.3.1) (2026-08-14)


### ⚙️ Refactors

* **fields:** product selector & shared UI refactor onto master (squash) ([a150ef0](https://github.com/Patricoaa/ERPGrafico/commit/a150ef0f8274128d4d803290c99c58616c902d4d))

## [0.3.0](https://github.com/Patricoaa/ERPGrafico/compare/v0.2.3...v0.3.0) (2026-08-04)


### ⚠ BREAKING CHANGES

* **entity-fields:** and  properties no longer exist.
Column order is now determined exclusively by  zone
(title→subtitle→header→detail→metric→footer) and definition order
within each zone.
* **entity-fields:** Column order in list view may change for entities that
relied solely on type-derived ordering. The new order is semantically
correct (title→subtitle→header→detail→metric→footer) but visually
different from the previous pure-order-based sort.

### ⚡ Performance

* Add explicit logging warnings for N+1 fallbacks in ProductSerializer ([595a620](https://github.com/Patricoaa/ERPGrafico/commit/595a620aba0f3b3e6aeccc00196b57038323ca37))
* Resolve N+1 queries in secondary ViewSets and Serializers ([7a006d8](https://github.com/Patricoaa/ERPGrafico/commit/7a006d8381a10d00b2fe5950dd8a2c6cba80b7a0))


### 🧪 Testing

* **core:** replace static N+1 grep test with runtime assertNumQueries ([4195d69](https://github.com/Patricoaa/ERPGrafico/commit/4195d697973f3f70d5ea87dd69313e10404ac9df))
* **fields:** add tests for new cardPlacement classification system ([da4a1d0](https://github.com/Patricoaa/ERPGrafico/commit/da4a1d0be450c62eaeed302bbf8dca38a9bfd4df))
* **fields:** add tests for order, resolveTitle, resolveSubtitle, getSubtitleExcludeKeys ([a1354a0](https://github.com/Patricoaa/ERPGrafico/commit/a1354a08f039c7c1573d3b68b78a77bd5b1a3326))


### 🚀 Maintenance

* align analytics panel layout and loading states to canonical contracts ([0362b6f](https://github.com/Patricoaa/ERPGrafico/commit/0362b6f1177fb185aa42d15bce2f7d064072ac6b))
* **demo:** reduce demo sales volume to 15-20 per month ([06232e0](https://github.com/Patricoaa/ERPGrafico/commit/06232e00413e85a467886bf0801d70bb0023dca5))
* **inventory:** remove Existencias subtab from products nav header ([f1a0eb6](https://github.com/Patricoaa/ERPGrafico/commit/f1a0eb6bef63aba29a92f58728256167bb154e99))
* **partners:** remove orphaned PartnerLedgerTab and its API chain ([3363c8a](https://github.com/Patricoaa/ERPGrafico/commit/3363c8a9d454c6ca4ec2c5b6018dc1641f534a27))
* **registry:** update ViewPolicy JSDoc to reflect new variant names ([3578ef5](https://github.com/Patricoaa/ERPGrafico/commit/3578ef5b6be3e64cf916abb2737567a12e8e322b))
* remove dead imports left by stale-data refactor ([507b961](https://github.com/Patricoaa/ERPGrafico/commit/507b961ecef13ea06a16fd56fe13b29a53475f99))
* remove redundant cardSkeleton showFooter false (default already false) ([df46e38](https://github.com/Patricoaa/ERPGrafico/commit/df46e38a289ecf514805a161c3c94f38e95ab683))
* remove unused EntityCard imports from 6 views ([414d91d](https://github.com/Patricoaa/ERPGrafico/commit/414d91dfcb297c6572bfb81bd2fcce02f5715f6c))
* **security:** update django-security-hunter config with allowlists and rationale ([dd0dc2e](https://github.com/Patricoaa/ERPGrafico/commit/dd0dc2ebed3b5a404816c8edaa1123dc9e020b5e))
* sync DB migrations for TimeStampedModel / AuditedModel field cleanup ([dd578a2](https://github.com/Patricoaa/ERPGrafico/commit/dd578a2d76b7faadf2b84c0f1d4c15d70c8e30b1))


### ✨ Features

* **accounting:** set card view as default for journal entries ([de8fcfa](https://github.com/Patricoaa/ERPGrafico/commit/de8fcfa61341005675f750154e82bb88e068736b))
* **accounting:** standardize entries card view + add center cardPlacement ([fdc433a](https://github.com/Patricoaa/ERPGrafico/commit/fdc433a64aa88d6d856b58749d23d528ef81a328))
* **actions:** simplify DataTable action column — ActionSingle + kebab-only ([83c6cab](https://github.com/Patricoaa/ERPGrafico/commit/83c6cab94533e8eed617942f0fcda2f88610888b))
* add AutoEntityCard support to remaining table-only views ([c3541f8](https://github.com/Patricoaa/ERPGrafico/commit/c3541f85859ba40790bcb843be832a61cdd8aee7))
* add compact variant to AutoEntityCard ([2fc138e](https://github.com/Patricoaa/ERPGrafico/commit/2fc138e1b1272fd249027377b85701f0e3c85ccf))
* add type-based heuristics for card placement ([a504087](https://github.com/Patricoaa/ERPGrafico/commit/a504087386e565dd35dc33d11784900088834338))
* **analytics:** mejorar las 4 vistas con nuevas pestañas y gráficos ([d8d83c2](https://github.com/Patricoaa/ERPGrafico/commit/d8d83c2106eb02cfe27e95bf41a8974b8d684327))
* **analytics:** move AnalyticsPanel from Drawer to DataTable custom view ([25d8104](https://github.com/Patricoaa/ERPGrafico/commit/25d81047a1568a4cf2c8bc573ed4b4827c9a5249))
* **analytics:** move tabs to toolbar, full-width content ([cbc2ce9](https://github.com/Patricoaa/ERPGrafico/commit/cbc2ce9313ef97fcd4d746b9340caaab8aa63cde))
* **AnalyticsPanel:** card presets, compact axes, legend fix, pie % labels ([9eca334](https://github.com/Patricoaa/ERPGrafico/commit/9eca33415d643d9c1b2431193d7345b734d1bd66))
* **analytics:** right-side 40% embedded panel with single-column layout ([8e0ca60](https://github.com/Patricoaa/ERPGrafico/commit/8e0ca60514d945250a241216c981de8675297231))
* **analytics:** sales analytics panel + extracciones BI + correcciones ([bc85cce](https://github.com/Patricoaa/ERPGrafico/commit/bc85cce55d8aa88d96a8fbf1ed251bf7e9ec8a2d))
* **badge:** Layer 1 categorical intents for payment-method chips (ADR-0064) ([eda0f1c](https://github.com/Patricoaa/ERPGrafico/commit/eda0f1c6a5d88cf1a829e95da75e18d12f6e254d))
* **billing:** agregar campo total a campos de DTE emitidos ([2f35a2e](https://github.com/Patricoaa/ERPGrafico/commit/2f35a2eb0985c6dc1f73de9a93eb03362b3ba282))
* **billing:** vista card por defecto para DTE emitidos y recibidos ([de2f9d2](https://github.com/Patricoaa/ERPGrafico/commit/de2f9d2c25b2c6505ad853e7a3e42765ee4a9858))
* **card:** add overview variant to AutoEntityCard for external DTO data ([0074283](https://github.com/Patricoaa/ERPGrafico/commit/00742833cb5accb04fa9bbc5dede036b817e83be))
* **card:** card view layout, subtitle composition, and DataCell ghost pills ([fa79d2a](https://github.com/Patricoaa/ERPGrafico/commit/fa79d2a5a1e51bce4799ba5d74addc069a15a67e))
* **card:** update AutoEntityCard resolution to prioritize Fields.ts meta ([fb0fdb6](https://github.com/Patricoaa/ERPGrafico/commit/fb0fdb67a13edc81fd66ae3ed1ac47b802f989ac))
* centralizar tooltipFormat en wrappers Nivo usar formatMoney/formatQuantity ([2c86665](https://github.com/Patricoaa/ERPGrafico/commit/2c8666530ac288004c0e182724d7e9396361a6df))
* **ContactLink:** replace ExternalLink icon with User icon on the left ([48d8b1c](https://github.com/Patricoaa/ERPGrafico/commit/48d8b1c4388eb69676b439233b1cfcb251f74dc9))
* convert attribute CRUD modal to drawer with value suggestions ([e27ed40](https://github.com/Patricoaa/ERPGrafico/commit/e27ed40dc2597a481c8ae8515b6ce1327fe3157e))
* **data-table:** add subtle border to embedded variant container ([68907fd](https://github.com/Patricoaa/ERPGrafico/commit/68907fd88bf99925c93fb65b020d98fa9e8fe858))
* **DisplaySection:** grid-cols-3 internos con scroll independiente por sub-sección ([2718e03](https://github.com/Patricoaa/ERPGrafico/commit/2718e034603bc3a832a36079e86f793238961d70))
* **DisplaySection:** ocultar Columnas en vistas que no las soportan ([6ec33f4](https://github.com/Patricoaa/ERPGrafico/commit/6ec33f4e42356a3a12fcb47a2d435c75ec1f16fc))
* **EmptyState:** centraliza resolución de iconos vía entity registry ([03a837f](https://github.com/Patricoaa/ERPGrafico/commit/03a837f3e26f90628d92b0eada610f5f09cdfa1c))
* enable list view for accounting entries; add minimal variant to AutoEntityCard ([7af8462](https://github.com/Patricoaa/ERPGrafico/commit/7af846249e1dfa9dc78f99861256b4d4eeed3a5e))
* enable list view for contacts, employees, absences, partners, payment-methods ([dad272a](https://github.com/Patricoaa/ERPGrafico/commit/dad272a7994b46fb69eef9c9362b321ee9de3e3f))
* **entity-card:** add actions prop to Header + deprecate Body actions ([7f491a1](https://github.com/Patricoaa/ERPGrafico/commit/7f491a17b20c347f46c71e031fc43203e5c13bbb))
* **entity-fields:** unified placement ordering for cards and list columns ([02e7e03](https://github.com/Patricoaa/ERPGrafico/commit/02e7e0345ab42c0f601225cae8e971fa8a61aca7))
* **entity-registry:** add cardVariant to all 51 entity entries ([bb72db8](https://github.com/Patricoaa/ERPGrafico/commit/bb72db856b0d1cec113c81a845434c00447644a5))
* **entity-registry:** add cardVariant to ViewPolicy ([67c4030](https://github.com/Patricoaa/ERPGrafico/commit/67c403034aebaae8ecc11141b393a2255c9365d2))
* **entity-registry:** habilita vista analytics en sales.saleorder ([605e4a9](https://github.com/Patricoaa/ERPGrafico/commit/605e4a973ca0b115c1bf166ee8667d2a0931bfd6))
* **EntityCard:** add layout presets (Metrics, Dashboard, Hero) + registry cardLayout ([6880550](https://github.com/Patricoaa/ERPGrafico/commit/688055062a43ac7f8fc269da8206b587beae27db))
* **EntityCard:** add ListItem/ListItemSkeleton, migrate bank overview sections ([3cba26f](https://github.com/Patricoaa/ERPGrafico/commit/3cba26fec1aec33427b66cd104c976ee8df429a4))
* **fields:** add CardTitleConfig, CardSubtitleConfig, EntityFieldsMeta, order, resolveTitle/resolveSubtitle ([332e745](https://github.com/Patricoaa/ERPGrafico/commit/332e74598396a120d98a484ac72f663bb5feba33))
* **fields:** add order property to Fields.ts for governance-violation views ([3ed165d](https://github.com/Patricoaa/ERPGrafico/commit/3ed165de382d98b4e4efff13e4897c73ce09040e))
* **fields:** toColumns() mirrors card subtitle/header ordering (ADR-0059) ([1da4ad2](https://github.com/Patricoaa/ERPGrafico/commit/1da4ad252e73838975b7e061aed92046e7514752))
* **filters:** grid-cols-3 interno para opciones de multi-select y single-select ([c13bdce](https://github.com/Patricoaa/ERPGrafico/commit/c13bdce2c82f5224fa3c44cb59ab68ec1ba8400a))
* **finances:** redesign BI analytics dashboard & fix metrics ([2ea89c5](https://github.com/Patricoaa/ERPGrafico/commit/2ea89c5f2df516ba50fbc5581e6e4fa59d0725b1))
* **finance:** unificar ReportTable y rediseñar LedgerDrawer con paleta CMYK ([d0f6503](https://github.com/Patricoaa/ERPGrafico/commit/d0f6503e10e562ec6e7e239b7e94f803f75b5942))
* **finance:** use rounded-sm on all StatCard and SectionCard in BI and Ratios dashboards ([0a4fbfc](https://github.com/Patricoaa/ERPGrafico/commit/0a4fbfc93b598d5f0741b456b9750245167d8f5b))
* **frontend:** declarative card layouts — metrics zone + type-based placement rules ([70b654d](https://github.com/Patricoaa/ERPGrafico/commit/70b654dee436d1c7b95d04c687486edb872dfa99))
* **groupBy:** server-paginated views switch to full-load mode when grouping active ([9b8b475](https://github.com/Patricoaa/ERPGrafico/commit/9b8b4759d55a3d2d8f99e17ac4f505d271aa76e1))
* **hr:** add 'sueldo' keyword to currency narrowing rule for header trailing ([f56b473](https://github.com/Patricoaa/ERPGrafico/commit/f56b473c3391f7abe603abd9379bfaddc236e68e))
* **hr:** add AnalyticsPanel to PayrollClientView with 4-tab layout (Resumen, Masa Salarial, Descuentos & Previred, Dotacion) ([06670fa](https://github.com/Patricoaa/ERPGrafico/commit/06670fa97a5318316e57632e8b77acbfbb5f77c7))
* **hr:** migrate HR module to AutoEntityCard + fix preexisting weight type errors ([431ad42](https://github.com/Patricoaa/ERPGrafico/commit/431ad420ad3e831c11da33a4393b598034017a4c))
* **hr:** register analytics view for hr.payroll in entity registry ([551aead](https://github.com/Patricoaa/ERPGrafico/commit/551aeadf92d8b92ea16d98df2f176fa4153aa9c6))
* implement adaptive heuristics and metadata hints for AutoEntityCard ([a45a30d](https://github.com/Patricoaa/ERPGrafico/commit/a45a30d1411de4ad7da73204bc71cc11b535c125))
* implement AutoEntityCard and migrate ContactsClientView ([99765c7](https://github.com/Patricoaa/ERPGrafico/commit/99765c778f170ff8b549f6e95b75dabaf1d05cdb))
* **inventory:** add 'Ajuste de Inventario' nav tab under Operaciones ([69bafab](https://github.com/Patricoaa/ERPGrafico/commit/69bafab411ada49aa562d6e1dfcaecd72cfde2de))
* **inventory:** add dynamic title and product selector to insights panel, sync aesthetics ([c11ae19](https://github.com/Patricoaa/ERPGrafico/commit/c11ae19d4d282a2bab7c5e1cd3fdf2c5e1640e07))
* **inventory:** add InventoryCount + InventoryCountLine models ([fa0b6fe](https://github.com/Patricoaa/ERPGrafico/commit/fa0b6fe16a5715d9463fc8a813aac774e7528553))
* **inventory:** add InventoryCount API methods ([ef913b6](https://github.com/Patricoaa/ERPGrafico/commit/ef913b6e584afcf266a0ffbd99a0da984c1b3f54))
* **inventory:** add InventoryCount serializers ([1a2e3cc](https://github.com/Patricoaa/ERPGrafico/commit/1a2e3ccbb3111d47a16880c1be4fdd46c46b0d6a))
* **inventory:** add InventoryCount TypeScript types ([c15c4f2](https://github.com/Patricoaa/ERPGrafico/commit/c15c4f2c56b2fddf1efe378ac28fdb16089201d9))
* **inventory:** add InventoryCountClientView and counts page ([2e06680](https://github.com/Patricoaa/ERPGrafico/commit/2e06680d2c1ea8a0bf3971983b3c25e941934f51))
* **inventory:** add InventoryCountService ([6d6e46c](https://github.com/Patricoaa/ERPGrafico/commit/6d6e46c782cade632886930a8969a80f2fbec67b))
* **inventory:** add InventoryCountViewSet + URL registration ([7f19c5b](https://github.com/Patricoaa/ERPGrafico/commit/7f19c5b42897d3047a978ee68028c2b6424278e8))
* **inventory:** add kardex KPIs, fix stock display, update sales/price KPIs ([53f0ce9](https://github.com/Patricoaa/ERPGrafico/commit/53f0ce9fb3a3e5ada32199f94a86c3ffc3f37b83))
* **inventory:** add prefix (siglas) field to category list view ([e51e8a1](https://github.com/Patricoaa/ERPGrafico/commit/e51e8a1aa4ff6b41367ff82f743db793b8671bc0))
* **inventory:** add useInventoryCounts hooks ([b19b4da](https://github.com/Patricoaa/ERPGrafico/commit/b19b4da276c259e687c1d6fb314caf86830f2ad3))
* **inventory:** ArrowRight on rows + detail Drawer (80vh bottom) + UnifiedSearchBar in lines ([6b21d81](https://github.com/Patricoaa/ERPGrafico/commit/6b21d810ff8c4e8da189fc1a5891da03302f1f21))
* **inventory:** embed stock movements DataTableView in ProductInsights panel ([b122cef](https://github.com/Patricoaa/ERPGrafico/commit/b122cefffbe7ac3a1aa4a62690372170a9283d1f))
* **inventory:** filter stock moves by direction in unified search ([cf3bbcf](https://github.com/Patricoaa/ERPGrafico/commit/cf3bbcf8af80009901292e66e7d30f696540d762))
* **inventory:** fix kpi heights in resumen and update valueSize to xl ([e3bf392](https://github.com/Patricoaa/ERPGrafico/commit/e3bf392d03a1129caa72b908b549e26c94e56cab))
* **inventory:** folio from entity registry + directional quantity in stock moves ([45ceebc](https://github.com/Patricoaa/ERPGrafico/commit/45ceebc92bbb8f91be0c6dc4a46769e3e59293d6))
* **inventory:** improve document table columns with canonical DataCell patterns ([6c54d58](https://github.com/Patricoaa/ERPGrafico/commit/6c54d5878268605d42395421cea7fe5eec5c287f))
* **inventory:** link inventory docs to source documents with DataCell.Entity ([3bc60e5](https://github.com/Patricoaa/ERPGrafico/commit/3bc60e5b02a495318ffc507be7edfd221f113827))
* **inventory:** major ProductInsights expansion - 9 tabs, split layouts, purchase/customer/supplier analysis ([b180df1](https://github.com/Patricoaa/ERPGrafico/commit/b180df183dd313d9e7b9fd3d650cd839b854fcf0))
* **inventory:** migrate Inventory complex views to AutoEntityCard batch 2 ([5fd1f9f](https://github.com/Patricoaa/ERPGrafico/commit/5fd1f9f53f99a9884cedc738089665049a8ba3a9))
* **inventory:** migrate Inventory simple views to AutoEntityCard ([5108166](https://github.com/Patricoaa/ERPGrafico/commit/51081660678eb8301c645aacfe4d5576f867c74a))
* **inventory:** redesign ProductInsightsPanel with 6 tabs, analytics charts and backend historials ([a687f30](https://github.com/Patricoaa/ERPGrafico/commit/a687f30d5df46db760649d67c809b64041bdd65b))
* **inventory:** register inventory documents as entity with canonical drawer patterns ([fb3d741](https://github.com/Patricoaa/ERPGrafico/commit/fb3d7414ce4ee3db636d2bc81c12afd8d8a7304b))
* **inventory:** restructure product analytics into resumen/ventas/compras tabs ([610a487](https://github.com/Patricoaa/ERPGrafico/commit/610a487394a07dd7a9979fd70ce61e8510ec07ac))
* **inventory:** server-aggregated analytics panel for products ([5895916](https://github.com/Patricoaa/ERPGrafico/commit/58959169671114e7bae41ba4f9c3aa0819290c99))
* **inventory:** server-aggregated analytics panel for stock moves (Kardex) ([f59b8a9](https://github.com/Patricoaa/ERPGrafico/commit/f59b8a988f93bf9159ca0cad9cb95302f2096959))
* **inventory:** set card as default view for warehouses ([70b8d29](https://github.com/Patricoaa/ERPGrafico/commit/70b8d29b92a1c7c6182f4b7807a2cf150e7b6794))
* **inventory:** split layouts for Sales/Purchases/Kardex, remove overview bars, price c/IVA in table and chart ([746d99d](https://github.com/Patricoaa/ERPGrafico/commit/746d99d68714d51de82161266f0f7269e5057c8b))
* **inventory:** status badge replaces Vista chip, single-row toolbar, input focus fix via EditableQtyCell ([70aee4e](https://github.com/Patricoaa/ERPGrafico/commit/70aee4ed04d3d7586a9cccd2433ee22fa9d21550))
* **inventory:** unificar rendering stock report en stockReportFields ([cb835cb](https://github.com/Patricoaa/ERPGrafico/commit/cb835cbeead1c5e10f19718248746a18f954ffb3))
* **inventory:** update sales insights chart to unit margin, adjust KPIs and top customers table ([17e342b](https://github.com/Patricoaa/ERPGrafico/commit/17e342be9f0bc512e8db6a50deea678a47dffb05))
* **inventory:** UX improvements — drawer header, QuantityDisplay, 'igual a stock teórico' bulk+row, 'Stock Real' column, search by SKU ([b90d38b](https://github.com/Patricoaa/ERPGrafico/commit/b90d38becbd7a1c2453ee7220b279eeb81f2663c))
* **login:** add always-on rotating CMY gradient border to login card ([7a01156](https://github.com/Patricoaa/ERPGrafico/commit/7a01156f93b585b523c0a06919271766dba6c6e7))
* migrate all remaining views to AutoEntityCard pattern ([7701d86](https://github.com/Patricoaa/ERPGrafico/commit/7701d86df3068d6aeb601cd7e26866138721a5f6))
* module launcher shows dynamic module icon with hover-to-hamburger transition ([56d59a6](https://github.com/Patricoaa/ERPGrafico/commit/56d59a67eef8ae09ec11f7c2bd9bd89fef39fe24))
* **navigation:** reestructuración a sistema de 6 niveles con NavigationMenu ([21f80ea](https://github.com/Patricoaa/ERPGrafico/commit/21f80ea1f90eff59e15968599c35ce87497132af))
* **Numpad:** add title to PaymentMethodSelector, fix discount title in POS ([c431fd5](https://github.com/Patricoaa/ERPGrafico/commit/c431fd5fa9b92823dba99eb310ada03a8f917685))
* **NumpadModal:** centered title with icon, seamless modal header/footer ([13f1a01](https://github.com/Patricoaa/ERPGrafico/commit/13f1a014278e27cb3a1350a4c8d89d0bfbc0e393))
* **NumpadModal:** large currency display, remove unused subtitles ([0d6f3bd](https://github.com/Patricoaa/ERPGrafico/commit/0d6f3bdb68c63fcbfaa7b254f329a0fdb0c3e6ba))
* **PanelHeader:** centered header layout with seamless borders for numpad modals ([8878d18](https://github.com/Patricoaa/ERPGrafico/commit/8878d18d9f59e9bc2ecfb4e23deb5f6183107049))
* **partners:** add column toggle, translated labels, and toggle filters to composition search ([68a765a](https://github.com/Patricoaa/ERPGrafico/commit/68a765a3b9ffd3322009b85437544f6f93b39034))
* **partners:** add partner evolution endpoint and temporal charts ([1dace7d](https://github.com/Patricoaa/ERPGrafico/commit/1dace7d9ce5a4eb6d8772330440287f016b208af))
* **partners:** add UnifiedSearchBar + columnToggle to PartnerLedgerDrawer ([3aa9b4a](https://github.com/Patricoaa/ERPGrafico/commit/3aa9b4a4c55b6551e26d6f22a2d7cf9536cda7c2))
* **partners:** add UnifiedSearchBar to equity composition view ([b4a5f76](https://github.com/Patricoaa/ERPGrafico/commit/b4a5f76e3201b806cac775300c60c88cfaab92b0))
* **partners:** migrate EquityCompositionTab to DataView with analytics view ([fe165e2](https://github.com/Patricoaa/ERPGrafico/commit/fe165e2dc81e3db43ca3ab50114d47fd796eab26))
* **partners:** replace ad-hoc EquityStatsDrawer with shared AnalyticsPanel ([6960c92](https://github.com/Patricoaa/ERPGrafico/commit/6960c926387b17766b672ddef483e22a7317ee6b))
* **partners:** show movement time and sort ledger newest-first ([6253817](https://github.com/Patricoaa/ERPGrafico/commit/62538177542eeb6f68fe65ab8f657dd2606ba92a))
* **pos:** add 3-dot menu for global discount, remove sync time and item counter from cart header ([828080c](https://github.com/Patricoaa/ERPGrafico/commit/828080cc137d7ddc593d0cdf88691fa8fe7ce2c2))
* **pos:** redesign approval card and unify cart button colors ([ca242f6](https://github.com/Patricoaa/ERPGrafico/commit/ca242f60fe2d2bf6a02e2d3cbf48e35fa60411b6))
* **pos:** replace discount input with compact Percent icon in cart items ([da6c5d0](https://github.com/Patricoaa/ERPGrafico/commit/da6c5d0abcca0c525bdea36c9651d2f45fa8c7dd))
* **pos:** toggle discount icon ↔ amount in cart items ([e62ec47](https://github.com/Patricoaa/ERPGrafico/commit/e62ec47a177db14c39aa97a47900c4afde6d93f9))
* product grid muestra costo con abreviación de UoM en calculadora ([60e6d4e](https://github.com/Patricoaa/ERPGrafico/commit/60e6d4e2d0b442b0e977b6e316d0e87b44620cd6))
* **products:** set card as default view ([c8abcc5](https://github.com/Patricoaa/ERPGrafico/commit/c8abcc556b0ac33e62e16452b4c698cd78755974))
* **profile:** add Cuenta Particular + 4 equity StatCards in 3-col layout ([4659f65](https://github.com/Patricoaa/ERPGrafico/commit/4659f65d8a0c8f5417b1d6d0f0baf86dd2edc1c2))
* **profile:** add PieChart with activeId for partner equity composition ([16fca4f](https://github.com/Patricoaa/ERPGrafico/commit/16fca4f3a45f481991691e397a0199f228993218))
* **profile:** migrate payrolls table to embedded variant ([489cf5f](https://github.com/Patricoaa/ERPGrafico/commit/489cf5f39d9e237a958586d7d341494e1b30cfd0))
* **profile:** sidebar KPIs + nameless partner card ([10d045b](https://github.com/Patricoaa/ERPGrafico/commit/10d045b7ccf7059d9649cd21c0a96ed4c210aac9))
* **profile:** unify payment sub-table columns — Tipo as text, Estado as StatusBadge ([e5bde4c](https://github.com/Patricoaa/ERPGrafico/commit/e5bde4ccad2a5d0f161d836f8b6c57dd0f0c7ab0))
* **purchasing:** declare DomainHubStatus as complex field in purchaseOrderFields, remove manual view wiring ([e9f2cb3](https://github.com/Patricoaa/ERPGrafico/commit/e9f2cb3b52357b81cceea99c1a9041efd804615d))
* **registry:** add viewPolicy to 11 entities missing it + consistency tests ([99cad32](https://github.com/Patricoaa/ERPGrafico/commit/99cad32024cccee3bfa4047a792614fda03d4d8f))
* **registry:** enable both list and card views for 26 entities ([2d26773](https://github.com/Patricoaa/ERPGrafico/commit/2d26773fc9d596f46a15310f705ee075019b1aa3))
* **sales:** declare DomainHubStatus as complex field in salesOrderFields, remove manual view wiring ([617fc8b](https://github.com/Patricoaa/ERPGrafico/commit/617fc8b85cf0e141d742e7280334a336e6459f9f))
* **sales:** rename POS device column header to 'Terminal de cobro' ([5e7ca08](https://github.com/Patricoaa/ERPGrafico/commit/5e7ca080d49b1dc450990d515be06452c118e121))
* **search:** add groupBy options to all unifiedSearchDef configs ([9a9c632](https://github.com/Patricoaa/ERPGrafico/commit/9a9c6324a243e7f4d16cd4f11530efb91477386b))
* **search:** add groupBy to inline UnifiedSearchConfig in 9 views ([f3e213b](https://github.com/Patricoaa/ERPGrafico/commit/f3e213b3afe2d900acc92ce51a6e8b919e0ae1ba))
* **search:** add useGroupByPagination hook for server-paginated views ([e598c60](https://github.com/Patricoaa/ERPGrafico/commit/e598c60c10d225079388308b4c489eaa1099111e))
* **search:** responsive range calendar with dropdown selects ([cf50302](https://github.com/Patricoaa/ERPGrafico/commit/cf50302070c26791e2027c5d4663306fbb6ca5bc))
* **seed:** multi-month demo data, 6 employees with payrolls, admin as partner ([3291ffb](https://github.com/Patricoaa/ERPGrafico/commit/3291ffb8b3ed2a47b29f3a51398877286f5e70f8))
* **settings:** add 'Registrar Pago de Capital' action to partner composition view ([26aa0ad](https://github.com/Patricoaa/ERPGrafico/commit/26aa0adc521ff0482f2d894b27ce42add93c7f59))
* **settings:** lock pending-capital amount in contribution wizard ([a093afd](https://github.com/Patricoaa/ERPGrafico/commit/a093afd182840fc5176cfffeb0509e77008709c0))
* **settings:** migrate GroupsClientView to createEntityFields schema ([f8011c6](https://github.com/Patricoaa/ERPGrafico/commit/f8011c678468322defc7d32f63d4b357f7b65e25))
* **settings:** promote accounts tabs to L4 navigation in header bar ([a27f03a](https://github.com/Patricoaa/ERPGrafico/commit/a27f03a2f47d29fee189aca3fa42840ecb7b4628))
* **shared:** add contact-card skeleton variant for contact grid selector ([9f9bee6](https://github.com/Patricoaa/ERPGrafico/commit/9f9bee6f9245101409f354bfc5249c410e207c9f))
* **shared:** add createEntityFields factory for DRY field mapping across DataTable/EntityCard/Kanban ([b38b90d](https://github.com/Patricoaa/ERPGrafico/commit/b38b90dd4b321dd87e4e24b25bd04eb8aa26d0f4))
* **shared:** add DataCell.CurrencyFlow for inflow/outflow currency display ([38a316f](https://github.com/Patricoaa/ERPGrafico/commit/38a316f160f8b7cf37778838f7bcee09e7847e8a))
* **shared:** add direction and showIcon props to DataCell.NumericFlow ([0558419](https://github.com/Patricoaa/ERPGrafico/commit/0558419ae10541e461fcf309b9eb3069e234a315))
* **shared:** add semantic props to DataCell.Text and DataCell.Currency ([7aea9a2](https://github.com/Patricoaa/ERPGrafico/commit/7aea9a2e7ed386436eea92d1cd923ca86a2c3c30))
* **shared:** dynamic PageSectionHeader title for analytics view ([a81cd3c](https://github.com/Patricoaa/ERPGrafico/commit/a81cd3c877b9bf99d104f396d42e108ff0677559))
* **shared:** enrich AnalyticsPanel with advanced KPI features from finance ([6ac8450](https://github.com/Patricoaa/ERPGrafico/commit/6ac8450585b99bb800a46749c1571e8d5b0f6118))
* **shared:** Phase 1 contracts — extend ViewPolicy, cardConfig, FieldDef, SubtitleItem ([bc41240](https://github.com/Patricoaa/ERPGrafico/commit/bc412407dd4542834eca4c4be6c9f2eff34cf7c8))
* **shared:** Phase 2 — AutoEntityCard variant engine + classifyFieldsByVariant ([475a614](https://github.com/Patricoaa/ERPGrafico/commit/475a6149aec42a3a49ae844be6ec43a9beba1a8a))
* **shared:** Phase 5 — migrate minimal views (loans, inventory movements) ([c42afc8](https://github.com/Patricoaa/ERPGrafico/commit/c42afc84d9cd22bc0f1006df8f4b80606884167f))
* **shared:** Phase 6 — migrate workflow views to variant system ([5baaa44](https://github.com/Patricoaa/ERPGrafico/commit/5baaa446eec4fd3c9009b0dfad68aff012e6060b))
* **shared:** Phase 7 — migrate metrics+footer views (accounts, employees) ([534022b](https://github.com/Patricoaa/ERPGrafico/commit/534022bb1a6e3b27cf9c2faf54a6330ef924bff5))
* **shared:** Phase 8 — migrate 14 simple views to variant system ([e6071db](https://github.com/Patricoaa/ERPGrafico/commit/e6071db16edee63439fd5b8c60decf69a1c2a634))
* **shared:** Phase 9 — add entityLabel to remaining 18 views ([6d67cff](https://github.com/Patricoaa/ERPGrafico/commit/6d67cffd2eefc270d4f6cc1bb1dac1f22f12cc9e))
* **StatCard:** HTML chart legend in CardHeader, remove Nivo SVG legends ([06ce92e](https://github.com/Patricoaa/ERPGrafico/commit/06ce92ea3acf9dba45d790e891c4c09d03d1a12c))
* StatusBadge → dot+text, DataCells font-sans ([6f60797](https://github.com/Patricoaa/ERPGrafico/commit/6f60797eaa3aa62e0d3a14c06d0019892d004d4d))
* StatusBadge variant='badge' for Modal/Drawer contexts ([c04df8b](https://github.com/Patricoaa/ERPGrafico/commit/c04df8b36fe2dea011ef08cabb1077d66cb4e148))
* **stock-report:** dynamic singular/plural UoM display ([26c400b](https://github.com/Patricoaa/ERPGrafico/commit/26c400b41bce34137cf7b4fb4fbd0e165be1c9bf))
* **table:** add expand-all toggle in expander column header ([86298e7](https://github.com/Patricoaa/ERPGrafico/commit/86298e714bae85eeb7f3c54ab5189dccd8555493))
* **treasury:** KPI cards en panels de analytics, remove SummaryTables y Actividad tab ([d8706e2](https://github.com/Patricoaa/ERPGrafico/commit/d8706e25b12af5d2a3ce331104f2afcf9d37dec9))
* **treasury:** reintroduce sourceDest field as 'Cuentas' text column ([737092a](https://github.com/Patricoaa/ERPGrafico/commit/737092a6c97336534b5574bbd5f4aa7f811130a7))
* **treasury:** reorganize analytics panels into 4 decision-oriented tabs ([9509c1f](https://github.com/Patricoaa/ERPGrafico/commit/9509c1f0acc186d57b57a633d882c69327ada78a))
* **treasury:** server-aggregated analytics panel for treasury movements ([363b34c](https://github.com/Patricoaa/ERPGrafico/commit/363b34c79535d955c8ebef8b43a49a9d7e5b21c5))
* **ui:** add opt-in compact table header, enable for journal entries ([64439e1](https://github.com/Patricoaa/ERPGrafico/commit/64439e142e57e5646b8adac8d9f2ba97e3864827))
* **ui:** dateTime field type with independent date/time weights ([dee9a3c](https://github.com/Patricoaa/ERPGrafico/commit/dee9a3c9a78c9db5fbe61a7733888f09b4cda63d))
* **ui:** default DataCell text to text-xs, use sourceDest field type ([596c124](https://github.com/Patricoaa/ERPGrafico/commit/596c1241579d1f9b651e41ff29fcbaec738299c8))
* **ui:** redesign analytics layout with left sidebar and unified rounded-sm cards ([ec8e017](https://github.com/Patricoaa/ERPGrafico/commit/ec8e017a8d823b232e117a7a8b63705fdafd7d57))
* **ui:** render flow DataCells as square tinted badges ([6890470](https://github.com/Patricoaa/ERPGrafico/commit/68904705159329acaa1a0dd75122323fb682f4b2))
* **ui:** replace left CMY accent with rotating CMY border on cards ([2cbbb82](https://github.com/Patricoaa/ERPGrafico/commit/2cbbb8205131c19066ece034997486a3f0e3f9b5))
* **ui:** spin CMY card border on hover, faster on focus/selected ([967dcb5](https://github.com/Patricoaa/ERPGrafico/commit/967dcb508f895c02f69f54d4a48437759dfa9efd))
* **UnifiedSearchBar:** integrar suffix y viewTabs como slots internos ([37fe96a](https://github.com/Patricoaa/ERPGrafico/commit/37fe96abe5031a37980430178254c7fd56b7c28b))
* **uom:** add display fields - name_singular, name_plural, abbreviation ([d8d68b8](https://github.com/Patricoaa/ERPGrafico/commit/d8d68b831c74f9ac82a5b23f1652b7c96cb418db))
* **view-helpers:** inject cardVariant from registry into card views ([165868b](https://github.com/Patricoaa/ERPGrafico/commit/165868bdac579f793b22ec01a4a96ea479afa33b))
* **views:** add DataCell.WorkflowSummary to list view for orders ([6a53007](https://github.com/Patricoaa/ERPGrafico/commit/6a530073e8325dd2e2067095a8686d06467754e0))


### ⚙️ Refactors

* **actions:** add structured data types + auto() to createEntityActions ([a965d6d](https://github.com/Patricoaa/ERPGrafico/commit/a965d6d08b9482975fc8c8bfd5f43a8e22def75c))
* **actions:** migrate ad-hoc action buttons to centralized system + extract hub-trigger helper ([b9fe836](https://github.com/Patricoaa/ERPGrafico/commit/b9fe836478ae79a30a9c6dd9e57a29ecb82d06e7))
* Add WorkOrderWriteSerializer to optimize mutations and prevent heavy nested instantiation ([e6a23a1](https://github.com/Patricoaa/ERPGrafico/commit/e6a23a1b6541ffda363cd74257eaaf7228d914fc))
* Added InvoiceWriteSerializer to split mutations from heavy detail reads ([9b5d33b](https://github.com/Patricoaa/ERPGrafico/commit/9b5d33bc53b0973d2d116d0733f7082996dbc3d8))
* **analytics-panel:** remove dead code and segmentation props ([a8a9aa3](https://github.com/Patricoaa/ERPGrafico/commit/a8a9aa3c2706f78827789321a8bd2578653100cc))
* **analytics:** consolidar tabs de Partners — 4 a 3 ([caf2daa](https://github.com/Patricoaa/ERPGrafico/commit/caf2daa74eb07415fa2532236ddd03ec7460356d))
* **analytics:** restructurar tabs Partners siguiendo diseño acordado ([231f2d7](https://github.com/Patricoaa/ERPGrafico/commit/231f2d7845ad9bd7ce50e9509f415fc312217488))
* **analytics:** unificar patrón analytics — helpers compartidos, GranularityControl, assignChartColors ([8fda075](https://github.com/Patricoaa/ERPGrafico/commit/8fda0755828793a439bb62a4299e3107b35a514c))
* **AutoEntityCard:** remove redundant variant props from 42 consumers ([99d5da9](https://github.com/Patricoaa/ERPGrafico/commit/99d5da9ba77d12ba7d861c0bdcb9a4c7dbd26c60))
* **badges:** migrate all badge consumers to shared Badge/Chip/StatusBadge (ADR-0069) ([db686c3](https://github.com/Patricoaa/ERPGrafico/commit/db686c3d54f8cd0e6b908031ab74fd2328ce19a7))
* **bank-center:** move actions from Footer to Header ([d647546](https://github.com/Patricoaa/ERPGrafico/commit/d6475464be583cafcbf9abb74fe06fb51e64d86a))
* **BankSections:** migrate Body+Field to EntityCard.Metrics ([67ca30d](https://github.com/Patricoaa/ERPGrafico/commit/67ca30d4bcaae903fd2f8b95208a0d517bb805cd))
* **billing:** limpiar campos duplicados, quitar cardGroupBy y agregar DomainHubStatus ([70334a4](https://github.com/Patricoaa/ERPGrafico/commit/70334a45dcd3c8ed2dd4fd9f4c478d0241573cea))
* **billing:** replace monolithic PurchasesPageClient with standard PurchaseInvoicesClientView ([2ded72d](https://github.com/Patricoaa/ERPGrafico/commit/2ded72d54f2c4cd64ce22a038a1e87d3ae15e9b0))
* **card-fields:** eliminate all trailing props via field definitions ([f6d6e16](https://github.com/Patricoaa/ERPGrafico/commit/f6d6e1648b854af2ee119d5e3cc7f1d15a190cb0))
* **card:** replace cardPlacement with new 4-zone placement system ([616cdb9](https://github.com/Patricoaa/ERPGrafico/commit/616cdb93faf5718e81ddf76cf10592bb2ed65351))
* centralize subtitles in entity-registry, eliminate 35 explicit JSX subtitles ([0232cfd](https://github.com/Patricoaa/ERPGrafico/commit/0232cfd153c280bf7509fbc58ca7b27b3914557c))
* **credits:** condensar panel expandido - eliminar AgingBar/badges, registrar acciones de castigo como DataCell.Action ([844ca2d](https://github.com/Patricoaa/ERPGrafico/commit/844ca2d10d263e435d238d28417ea29d0772df6c))
* delegate title/subtitle to auto-assignment and remove surfaces constraint ([ab762e4](https://github.com/Patricoaa/ERPGrafico/commit/ab762e4aa7367a66b21fd41f3ddc30a376f99b91))
* **DisplaySection+FilterSection:** stack vertical + grid-cols-3 para toggles ([c3e1911](https://github.com/Patricoaa/ERPGrafico/commit/c3e1911ed3fa27df1e27cbb0000d00891d25deed))
* eliminate DomainCard, compose EntityCard directly in each ClientView ([8750095](https://github.com/Patricoaa/ERPGrafico/commit/87500955ee203faa8cd9204d963de1cd0155c936))
* **entity-card:** migrate actions from Body to Header across 20 files ([8a36eaf](https://github.com/Patricoaa/ERPGrafico/commit/8a36eaf845f7e893fc6529644e1f25f0f0cb0594))
* **entity-fields:** add DataCell.Category primitive for chip-category ([bd3fa06](https://github.com/Patricoaa/ERPGrafico/commit/bd3fa0602858ea9ecea5514acc50ae1e908062e1))
* **entity-fields:** migrate trivial computed fields to standard types ([cc1a9f8](https://github.com/Patricoaa/ERPGrafico/commit/cc1a9f866806cbaa74f554facf6b2b6e7837241c))
* **entity-fields:** remove order and cardPlacement — placement is sole source of truth ([82cd5a4](https://github.com/Patricoaa/ERPGrafico/commit/82cd5a46ee2399b9bf795dd0aaf3c3e8ce2f474e))
* **entity-fields:** shrink placement surface, header-last lists, zone-driven font-weight, reintroduce numericFlow (ADR-0067) ([1dcae3c](https://github.com/Patricoaa/ERPGrafico/commit/1dcae3cb064933a1523fc4b236a62a20f5bc112e))
* **entity-fields:** unify 3 duplicated cell renderers into single renderCell ([fc23a6b](https://github.com/Patricoaa/ERPGrafico/commit/fc23a6b37b6c80f17738a8863577ea571cba1b78))
* **EntityCard:** centralize ad-hoc workflow card layouts into EntityCard.WorkflowBody ([a48b8c0](https://github.com/Patricoaa/ERPGrafico/commit/a48b8c0172a1ffcaca3cca13d2099e66d53feba3))
* **EntityCard:** replace bare ArrowRight with DataCell.ActionSingle in workflow card headers ([7b29d63](https://github.com/Patricoaa/ERPGrafico/commit/7b29d631db0fe85fa4b444c51626da6681aeda03))
* **fields:** discriminated-union FieldDef, cellProps removal, unified null policy (ADR-0066) ([b36f48b](https://github.com/Patricoaa/ERPGrafico/commit/b36f48b7202769f81d8c97f9f67ae8b7e3c5176c))
* **fields:** migrate inline columns to *Fields.toColumns() across views ([74db86e](https://github.com/Patricoaa/ERPGrafico/commit/74db86e8c2a458a7c4c87dd09214c3628a6e16ee))
* **fields:** migrate last 3 explicit title= props to meta.title single source of truth ([ec8757d](https://github.com/Patricoaa/ERPGrafico/commit/ec8757daff7151e4591dbdbf6a322ce55941e8f6))
* **fields:** migrate money fields rendered manually to currency type ([c63731f](https://github.com/Patricoaa/ERPGrafico/commit/c63731fcaa79c42942abe5504e36ab4e207e9afe))
* **fields:** remove dead fieldtypes, merge complex into computed (ADR-0066) ([a283742](https://github.com/Patricoaa/ERPGrafico/commit/a2837425f1abf1e44342f5ec5c0e39056157de51))
* **fields:** remove redundant cardPlacement overrides + use formatEntityDisplay for POS prefix ([0dbc292](https://github.com/Patricoaa/ERPGrafico/commit/0dbc29250176d86317bd49923e9326076ee98bb9))
* **fields:** unify list/card fields — eliminate Pattern B/C drifts ([fab160c](https://github.com/Patricoaa/ERPGrafico/commit/fab160cbd9b424f8e9d9b908ebe999c70b9e0c81))
* **frontend:** migrate useState+useEffect data fetching to TanStack Query hooks (Fase 1) ([4447dcb](https://github.com/Patricoaa/ERPGrafico/commit/4447dcb3f30c9d9c7052651766ac37881307c92c))
* **frontend:** unify drawer URL patterns — migrate ?detail= to ?selected=&action=view ([4655c34](https://github.com/Patricoaa/ERPGrafico/commit/4655c34cfb8ea1f734ecf46a749e6d0d58273c10))
* **hr:** move 'generar borradores' to secondary toolbar actions dropdown ([ad155e6](https://github.com/Patricoaa/ERPGrafico/commit/ad155e686177dfbd24cb89c2be1245c7db5b1a59))
* **hr:** purify DataCell usage in PayrollClientView ([f180f63](https://github.com/Patricoaa/ERPGrafico/commit/f180f63fef869c5b6cbf063c7a2861f09d1c40b9))
* **hub:** replace inline skeleton with SkeletonShell, remove HubSkeleton ([f03e214](https://github.com/Patricoaa/ERPGrafico/commit/f03e2148b105a96721b1657e55ea83ad7e69b6c6))
* **inventory:** dynamic card icon by movement direction + uniform flow typography ([3e15598](https://github.com/Patricoaa/ERPGrafico/commit/3e15598822ccd8640618782db451440a278d588e))
* **inventory:** homogenize InventoryCountClientView with other inventory views ([4083d73](https://github.com/Patricoaa/ERPGrafico/commit/4083d7376fd34c5c5cdd0628b4eba283ae83a292)), closes [#7](https://github.com/Patricoaa/ERPGrafico/issues/7)
* **inventory:** reestructurar navheader — consolidar configuración ([45f02e2](https://github.com/Patricoaa/ERPGrafico/commit/45f02e2f0dfc10f90183880fc2d9d0df41396395))
* **inventory:** remove borders and migrate history tables to DataTableView with pagination ([40d26bd](https://github.com/Patricoaa/ERPGrafico/commit/40d26bdf2e9e6fbec86b2a0d4a97e1af86405089))
* **inventory:** remove DocumentCreateWizardDrawer, add InventoryCountClientView to barrel ([95bb4de](https://github.com/Patricoaa/ERPGrafico/commit/95bb4dec54b94933c08b2fff5551ae8e794f12b9))
* **inventory:** remove legacy adjustment modal and endpoint ([4791a11](https://github.com/Patricoaa/ERPGrafico/commit/4791a11bcc3b5660f30d31b0a68b51e47dce2243))
* **inventory:** remove redundant Valor tab from stock moves analytics panel ([49f024f](https://github.com/Patricoaa/ERPGrafico/commit/49f024fa3d3fbd9e85efea3d7410d07231f6a5bb))
* **inventory:** reorganizar navheader — almacenes a existencias, categorías/atributos directos en productos ([d8286dc](https://github.com/Patricoaa/ERPGrafico/commit/d8286dc1894dddd4e05350678bb9a53476f30e8e))
* **inventory:** streamline stock move fields and expand card layout ([b8340f2](https://github.com/Patricoaa/ERPGrafico/commit/b8340f2b2ac7dd72fb412dd2c421f1e6edf70ab7))
* **ledgers:** map partner, accounting and credit ledgers to *Fields.ts ([10002ee](https://github.com/Patricoaa/ERPGrafico/commit/10002eef23e9bcd7d5eccc5846e3588e57b68662))
* migrate 4 escape hatches to declarative fields ([ae62350](https://github.com/Patricoaa/ERPGrafico/commit/ae62350ae9fb5540da0b2f74a8384870e9073418))
* migrate legacy manual EntityCard views to AutoEntityCard ([8d87f78](https://github.com/Patricoaa/ERPGrafico/commit/8d87f786f4d05c6fd95668fce6cfad5a8dd3ee6d))
* migrate P1+P2 ad-hoc currency displays to DataCell.CurrencyFlow ([df316a1](https://github.com/Patricoaa/ERPGrafico/commit/df316a115a6ac6154cf2a8cc3a7dd8ad386cc08a))
* move CmykRing to card edge, fix ring sizing and background ([8a1d4ce](https://github.com/Patricoaa/ERPGrafico/commit/8a1d4cebf9e4af692ee42ebae5af3b53636943b8))
* move L4 tab bar into top bar center zone ([625538e](https://github.com/Patricoaa/ERPGrafico/commit/625538e712af12ebaa2e007079d5fa91296c1bc7))
* move L4 tab bar into top bar center zone ([c9199df](https://github.com/Patricoaa/ERPGrafico/commit/c9199dfaba0d1fa577b48833a265d5f3f062c1a4))
* **Numpad:** calculator-like layout with header title+icon ([9d646d2](https://github.com/Patricoaa/ERPGrafico/commit/9d646d26223b62281c6f039b790bd8ddd98f9e5b))
* **Numpad:** seamless calculator layout, header title+icon above displayValue ([12b13c2](https://github.com/Patricoaa/ERPGrafico/commit/12b13c241e393c50c9c82bf27f963ef2feb50d77))
* overhaul card placement hierarchy with complex type, header capacity rules, and auto-subtitle composition ([3afff72](https://github.com/Patricoaa/ERPGrafico/commit/3afff72d0fb938567826d04b57a85a94fe4f4abb))
* PartnerLedgerDrawer columns — DataCell.Date/Currency, chip tipo, remove asiento ([a99976c](https://github.com/Patricoaa/ERPGrafico/commit/a99976c1bba0bb1075382534886cf91dfebde4fd))
* **PaymentMethodSelector:** remove method label and remaining info from Numpad modal ([48ab255](https://github.com/Patricoaa/ERPGrafico/commit/48ab2556f638d961d0ee820d6454f6da4f70fef2))
* **pos:** canonical GenericWizard + touch layout for session open/close ([9f745af](https://github.com/Patricoaa/ERPGrafico/commit/9f745af827c17587cf115ef48287b2737c43a5b9))
* **pos:** clean POS session card layout ([61aa1c2](https://github.com/Patricoaa/ERPGrafico/commit/61aa1c2450e8197208252b1f8ace84d2ade1ea91))
* **ProductGrid:** card layout — Plus centered, favorite top-right image, badge below name, price right of name ([470f46d](https://github.com/Patricoaa/ERPGrafico/commit/470f46de2266ab32de7f87600abc6468e5658010))
* **ProductGrid:** density variants, card redesign, badge simplification ([425a5a3](https://github.com/Patricoaa/ERPGrafico/commit/425a5a34e2ac56b983d625ca7ae958224931d63d))
* **profile-partner:** flat layout, running balance, remove URL params ([0b8284f](https://github.com/Patricoaa/ERPGrafico/commit/0b8284f81d66da3addc446453a6e67300766dd55))
* **profile:** redistribute partner KPI cards and analytics-style distribution chart ([687296f](https://github.com/Patricoaa/ERPGrafico/commit/687296fd244a20975d98f7a7f5a13c5451e52ffb))
* **profile:** restructure partner tab layout without Societaria card ([aa457c8](https://github.com/Patricoaa/ERPGrafico/commit/aa457c807c65e16ff088a9f0f681d64c4d4e6c8a))
* purify DataCell usage across 12 ClientView files ([c04dbe0](https://github.com/Patricoaa/ERPGrafico/commit/c04dbe0ef146936d8ef4fa7af2c1aaae1023b8e6))
* **registry:** clean cardVariant + remove deprecated cardLayout/legacyCardVariant ([9f1d5dd](https://github.com/Patricoaa/ERPGrafico/commit/9f1d5ddc71ee67aa973de36737cb00dfcac3b6f3))
* **registry:** deprecate titleField/subtitleField/subtitleRenderer in entity-registry ([5ce959a](https://github.com/Patricoaa/ERPGrafico/commit/5ce959a167c0d5c434d90a3a86c4ef1bdb68c892))
* **registry:** update ViewPolicy cardVariant to use summary variant ([4024718](https://github.com/Patricoaa/ERPGrafico/commit/402471866650f88b9af867b40c5bd7253e56736b))
* remove ClosuresSkeleton and switch ContactDrawer to list views ([21bc2be](https://github.com/Patricoaa/ERPGrafico/commit/21bc2beaaac4cbe94bfa0ea6a86aa98ce97012d4))
* remove CmykRing marks and dot-grid from ProfileSidePanel ([738f327](https://github.com/Patricoaa/ERPGrafico/commit/738f3276a9a5467ccb10cfc74faef44e7a045f59))
* remove CmykRing registration marks from PrepressPanel ([59fb248](https://github.com/Patricoaa/ERPGrafico/commit/59fb248bcfdabb372aca0aaf3e8cb8271a926534))
* remove explicit cardPlacement from field definitions ([1ea23e7](https://github.com/Patricoaa/ERPGrafico/commit/1ea23e7d390559a6aecbf37da1843de1f7d9fcca))
* remove explicit cardPlacement from field mappings ([54e8bd2](https://github.com/Patricoaa/ERPGrafico/commit/54e8bd28286f128cd0d727eb7613cc82938b7dbb))
* rename Nota de Venta to Orden de Venta and NV to OV ([cbb40b0](https://github.com/Patricoaa/ERPGrafico/commit/cbb40b0ab12bfe59e4ad8fcad37c98c0db382fb2))
* route all detail fields to center header, deprecate bodyDetail zone ([1353627](https://github.com/Patricoaa/ERPGrafico/commit/1353627ed01d9901d819b93a4886e1f47a553f08))
* **sales-analytics:** mejoras TAB Resumen ([529a811](https://github.com/Patricoaa/ERPGrafico/commit/529a8110e2c923bcf30bd860ff5dbb80d2c2138f))
* **sales:** drop Cuenta column from POS session list ([88baec2](https://github.com/Patricoaa/ERPGrafico/commit/88baec269512efd71132ab2caeceee0b90854332))
* **searchbar:** integrar botón de despliegue dentro del searchbar ([cdfec7b](https://github.com/Patricoaa/ERPGrafico/commit/cdfec7b5a820cf544cc3658398970b7aea85385a))
* **seed:** robust multi-month seed with proper F29 lifecycle and period closing ([9f392d0](https://github.com/Patricoaa/ERPGrafico/commit/9f392d0fc5e4703db9456d3109e57fba3face605))
* **shared:** compact text-left table header and cell padding ([4f612a2](https://github.com/Patricoaa/ERPGrafico/commit/4f612a229d35e7079f9ee1e6b26236fe8642fd05))
* **shared:** extract KPIWrapper, KPIValue, DeltaBadge, SectionCard to shared ([f645d2f](https://github.com/Patricoaa/ERPGrafico/commit/f645d2ffd9a2f130a09400edc12d481d87b43ad0))
* **shared:** homologate chart layouts and legends across BI and Ratios using SectionCard ([cea34d6](https://github.com/Patricoaa/ERPGrafico/commit/cea34d6cf06430a47dbaacea29af8f036a13b1a7))
* **shared:** unify DataCell.Status to canonical ghost pill, drop dead variant prop (ADR-0065) ([4f7b781](https://github.com/Patricoaa/ERPGrafico/commit/4f7b78140dba4fc5219929d3972427fe4d92485e))
* Split ContactSerializer, EmployeeSerializer, PayrollDetailSerializer, F29DeclarationSerializer into Detail and Write to optimize mutation speeds ([e181b30](https://github.com/Patricoaa/ERPGrafico/commit/e181b3089568e416d10207f24f1792e95836386f))
* Split ProductSerializer into ProductListSerializer, ProductWriteSerializer and ProductSerializer to prevent N+1 and avoid monolithic structure ([cce58c7](https://github.com/Patricoaa/ERPGrafico/commit/cce58c7bd8510e21931222e989b3eca07db55556))
* Split TreasuryMovementSerializer into List, Write and Detail to prevent N+1 on large sets ([d858bed](https://github.com/Patricoaa/ERPGrafico/commit/d858bed11aa71a9135deae2b38ceb85d83799fa8))
* **toolbar:** remove analytics button from DataTableToolbar ([9b19706](https://github.com/Patricoaa/ERPGrafico/commit/9b1970608e564f073d1e19f34272d66d95b238ac))
* **treasury:** migrate 3 manual EntityCard views to AutoEntityCard overview variant ([e563f07](https://github.com/Patricoaa/ERPGrafico/commit/e563f079f1911c270a777407ebb516dc98ff44c3))
* **treasury:** migrate bank subtabs to L4 navigation menu ([ed41ef1](https://github.com/Patricoaa/ERPGrafico/commit/ed41ef100b5fdefa23f70bfca7d79ab67dc9a6ea))
* **treasury:** normalize fields for credit card statements ([2032ed4](https://github.com/Patricoaa/ERPGrafico/commit/2032ed48316f140c45f704941877ba813ecc5c69))
* **treasury:** POS session opens by terminal; treasury_account is an immutable snapshot ([4ceb547](https://github.com/Patricoaa/ERPGrafico/commit/4ceb547bb9267ddf72ab727990ea16c747ec962b))
* **treasury:** remove flowColumn from all movement views ([a889d35](https://github.com/Patricoaa/ERPGrafico/commit/a889d35ac56e676821e9fa222e9ee7aff93f3bcd))
* **treasury:** remove origin/sistema field from movementFields ([9251de8](https://github.com/Patricoaa/ERPGrafico/commit/9251de84ca6fdc9aacd6943180cd8b08817c4479))
* **treasury:** remove sourceDest field from movementFields ([e5fbe7c](https://github.com/Patricoaa/ERPGrafico/commit/e5fbe7c3f0e90c5c6c9b4e4284c68e761316434f))
* **ui:** default MoneyDisplay and DataCell empty states to font-medium ([3d6f34a](https://github.com/Patricoaa/ERPGrafico/commit/3d6f34a3ab4617c6d73c80748330c3ecb3b21bf7))
* **ui:** default MoneyDisplay to font-normal, forward weight prop ([af16341](https://github.com/Patricoaa/ERPGrafico/commit/af163415a680781c823f174864f31adbf7311400))
* **ui:** drop tracking-tight from MoneyDisplay to align with DataCell.Text ([25c741f](https://github.com/Patricoaa/ERPGrafico/commit/25c741ff65ba6856290c0783070513bfe241b87c))
* **ui:** estandarizacion de Accounting - eliminar antipatrones sync en EntriesClientView y AccountingClosuresClientView ([0b76934](https://github.com/Patricoaa/ERPGrafico/commit/0b76934e9d1238c97d000981b2ddb12645c4141b))
* **ui:** estandarizacion de drawers y eliminacion de antipatron sync-state en Treasury, Settings e Inventory ([c9f00e6](https://github.com/Patricoaa/ERPGrafico/commit/c9f00e68ad7ff5dabc652275eadc6706c6f94563))
* **ui:** estandarizacion de PurchasingOrdersClientView - eliminar antipatron checkoutOpen sync ([5edc715](https://github.com/Patricoaa/ERPGrafico/commit/5edc715ef0a774a6b95222acba10a260a8d86abb))
* **ui:** estandarizacion de reporte POS en modulo Sales y eliminacion de useEffect ([c29420c](https://github.com/Patricoaa/ERPGrafico/commit/c29420cee069b094d28ae404368a1e4e96683eab))
* **ui:** unify card title/subtitle auto-detection in entity-fields ([4c33165](https://github.com/Patricoaa/ERPGrafico/commit/4c33165fc89efaf55b929b9c30305b4a27b66bd6))
* **ui:** unify DataCell.Number empty dash with MoneyDisplay ([f246f3c](https://github.com/Patricoaa/ERPGrafico/commit/f246f3c0cbd22aa0e613e2f1b34dad76f2acb114))
* **ui:** use dateTime field type for timestamp-backed date fields ([589c5a0](https://github.com/Patricoaa/ERPGrafico/commit/589c5a0e4f9846a4813105fe7c5119ddee4f65d0))
* **UnifiedSearchBar:** integrar column toggle, sort y view tabs dentro del dropdown ([560590e](https://github.com/Patricoaa/ERPGrafico/commit/560590e4c57e5799f48d96d04d1f2c2ec9233c70))
* unify EntityCard variants and migrate subcomponent injection to fields ([af09aec](https://github.com/Patricoaa/ERPGrafico/commit/af09aecc4dafae9cfd8e593daa7b64b9f86ed1f6))
* unify expandable table pattern across profile and credits ([5eadeab](https://github.com/Patricoaa/ERPGrafico/commit/5eadeabda2169b77bc000c9fac584a00cc460b50))
* unify tree/expandable table patterns, remove dead code ([2f461e6](https://github.com/Patricoaa/ERPGrafico/commit/2f461e6a23af974a981196eef1d19632b559c33a))
* **views:** automate HubTrigger column injection in DataTableView ([54e0e9f](https://github.com/Patricoaa/ERPGrafico/commit/54e0e9fb99ea1f0131e57be3f6bf2743a12631d9))
* **views:** migrate 13 redundant AutoEntityCard views to Fields.ts meta ([3b72d94](https://github.com/Patricoaa/ERPGrafico/commit/3b72d94fa3f1d6cb70edbf6c86e3617dbe3fef95))
* **views:** migrate 29 conflicting AutoEntityCard views to Fields.ts meta ([6574a12](https://github.com/Patricoaa/ERPGrafico/commit/6574a121f8ee1f53936bda764a4c35f83b477556))


### 📚 Documentation

* **actions:** update contracts for structured data + auto-detection ([b219002](https://github.com/Patricoaa/ERPGrafico/commit/b2190026b88702d7609b0d8a9ea441c9f32e1c77))
* **ADR-0056:** card variant single source of truth ([9ef4fdc](https://github.com/Patricoaa/ERPGrafico/commit/9ef4fdc2ec35afa8a7b3b9a9fa43849c8427cc46))
* **adr:** 0066 — discriminated-union FieldDef + total type→cell registry ([e9fe90c](https://github.com/Patricoaa/ERPGrafico/commit/e9fe90c9a0b122a141382fb8ced229810335232e))
* **adr:** close ADR-0054/0055 as superseded by 0066; document DataCell.Category ([6b68d61](https://github.com/Patricoaa/ERPGrafico/commit/6b68d613687c164dba4e443f59f9c00dd3c75507))
* **contracts:** add component-fields.md as source of truth for field type assignment ([8854576](https://github.com/Patricoaa/ERPGrafico/commit/8854576382001881aa18aac8a671d16e0e472ee2))
* **contracts:** reconciliar 8 contratos restantes con codigo real (auditoria DOC>APP lote 3) ([237a447](https://github.com/Patricoaa/ERPGrafico/commit/237a44786f6276a975d345d0907836eae2ad0997))
* **contracts:** reconciliar api-contracts.md con rutas reales del backend (auditoria DOC>APP lote 2) ([d188d02](https://github.com/Patricoaa/ERPGrafico/commit/d188d027c7c48eee19eca70828a468e31ef10a4d))
* **contracts:** reconciliar componentes/hooks/navegacion con codigo (auditoria DOC>APP lote 1) ([c633717](https://github.com/Patricoaa/ERPGrafico/commit/c633717328b2e477dc9f05dc9b6298d8a462f0c7))


### 🐛 Bug Fixes

* **accounting:** hardcode journal entry origin field to subtitle placement ([87ea389](https://github.com/Patricoaa/ERPGrafico/commit/87ea389a8b4094fe204d2d21276d64889ada01dd))
* **accounting:** journal entry card fields, variant from registry, subtitle date ([a9fbfc5](https://github.com/Patricoaa/ERPGrafico/commit/a9fbfc5c34fc5b7912f04f17ff6b0f9d78521aa5))
* **actions:** migrate all modules to structured data for arrow/kebab auto-detection ([d3c8f3c](https://github.com/Patricoaa/ERPGrafico/commit/d3c8f3cd7cc90a61f47487a79e0f2688edc06c70))
* add key to ProductsPage createAction to resolve DataTableToolbar missing key warning ([aaef93a](https://github.com/Patricoaa/ERPGrafico/commit/aaef93acd86ef0fa5713739bf533b4932e13eb03))
* add meta.title to toColumns() and extend translateFieldName dictionary ([c94aa8f](https://github.com/Patricoaa/ERPGrafico/commit/c94aa8f9f7da113e08f1b4d098a064f13eec13ee))
* add rounded borders and top spacing to pagination in all DataTable modes ([d4dd31d](https://github.com/Patricoaa/ERPGrafico/commit/d4dd31d964a866177b78820d53dd4521889ece75))
* add top padding to analytics panel tabs to prevent sticking to drawer header ([d578ed2](https://github.com/Patricoaa/ERPGrafico/commit/d578ed25c74f93ad61e1d491dc8fd5ada52b802b))
* align AttributeValue field name with backend API (name → value) ([9b10dc6](https://github.com/Patricoaa/ERPGrafico/commit/9b10dc60d0676a0c1c19c1735b7d00318c509784))
* align CmykRing and Cart buttons to CMYK order ([f2fda07](https://github.com/Patricoaa/ERPGrafico/commit/f2fda07213096e111ea5b0b50707b83993685304))
* align StatusBadge font size with DataCell baseline ([5d6183b](https://github.com/Patricoaa/ERPGrafico/commit/5d6183b5dec9cbdaa8cc5e18d47186b488d867f2))
* **analytics:** add flex-none to TabBar to prevent width expansion ([be494b9](https://github.com/Patricoaa/ERPGrafico/commit/be494b964709f99d851d9cfbedc54288b5ffbe69))
* **AnalyticsChart:** NaN axes labels, pie % labels, legend overlap ([af8262f](https://github.com/Patricoaa/ERPGrafico/commit/af8262fcf324fc4940dbf0bf220dadb10d7a4d51))
* **analytics:** constrain tab width, remove content padding ([611c123](https://github.com/Patricoaa/ERPGrafico/commit/611c123f85f7ac61156e4f58ee52ff76b122c1cb))
* **analytics:** match tab container height to toolbar elements ([c798e2b](https://github.com/Patricoaa/ERPGrafico/commit/c798e2b7f78287918aacfe5e90aa0219f7977c0c))
* **AnalyticsPanel:** use gap on parent instead of pr-4 on sidebar so content fills full available width ([a64c3d3](https://github.com/Patricoaa/ERPGrafico/commit/a64c3d325da510ef48654d7b39409d32e294887e))
* **auto-entity-card:** keep flow fields in header trailing ([dcd287e](https://github.com/Patricoaa/ERPGrafico/commit/dcd287efb50109589d145c098ce2f0957b1dc941))
* **AutoEntityCard:** remove variant='full' default to enable registry fallback ([afce64d](https://github.com/Patricoaa/ERPGrafico/commit/afce64daab59ed25c33aa3ce1427480e53f4ca04))
* **backend+frontend:** optimize partners/employees endpoints and surface API errors ([658f648](https://github.com/Patricoaa/ERPGrafico/commit/658f648a880bc4673f85be6439667beeb699df93))
* **billing:** corregir títulos DTE, folios y duplicación de HubStatus en cards ([65e1a97](https://github.com/Patricoaa/ERPGrafico/commit/65e1a978c760ef7548157a2aa1bc8fce3bad49e8))
* **billing:** folios incluyen prefijo DTE del entity registry ([849f2a0](https://github.com/Patricoaa/ERPGrafico/commit/849f2a069f27edbc818ecc046ff2825a44ad0722))
* **billing:** replace quantity_pending property filter with annotated expression in POS checkout ([480f388](https://github.com/Patricoaa/ERPGrafico/commit/480f3889f394c7ed38a1dd2951a3ca59b55bd22c))
* **billing:** resolver key duplicado 'status' eliminando StatusBadge redundante ([71e22e0](https://github.com/Patricoaa/ERPGrafico/commit/71e22e005ca90004e960e88f2e008a7b54b491cf))
* **bom:** resolve UoM selector always disabled for material lines ([287c3a6](https://github.com/Patricoaa/ERPGrafico/commit/287c3a668db5b2a0b1dced35dd5b3fec505f0b72))
* bump PopoverContent z-index from z-[100] to z-[200] so filter dropdowns render above Drawers (z-50) ([94d7aa5](https://github.com/Patricoaa/ERPGrafico/commit/94d7aa5816d5df72cae1c841fa22d3d84a5152c4))
* **card-fields:** remove duplicate total from workflow views ([636f298](https://github.com/Patricoaa/ERPGrafico/commit/636f2985778794585092d6f04e0a040cf5aabd31))
* **card:** cascade cardPlacement resolution, remove subtitle black-hole ([698877f](https://github.com/Patricoaa/ERPGrafico/commit/698877f9d269b80a613c14b603f4bbfa84ce0afa))
* **card:** center detail font-normal override ([7b659c1](https://github.com/Patricoaa/ERPGrafico/commit/7b659c122cab3fa3f828723e34cbe7408697b161))
* **card:** currency as priority not exclusion, resolveSubtitle skips title ([01482b8](https://github.com/Patricoaa/ERPGrafico/commit/01482b819104961964d7d34348c88586ab59797b))
* CardField keys use def.key (snake_case) instead of JS object key ([58ef2cd](https://github.com/Patricoaa/ERPGrafico/commit/58ef2cd2902e9ca68670893eb4abf435b221e521))
* **card:** reorder title fallback before cascade in toCardFields ([cd3e2a9](https://github.com/Patricoaa/ERPGrafico/commit/cd3e2a921e8daaf1dba4668251fc6be44730c631))
* **cards:** resolve auto-compose subtitle by data key, drop legacy subtitle bridge (ADR-0059) ([3c4975a](https://github.com/Patricoaa/ERPGrafico/commit/3c4975ad5c5510be0d0c0afc8a112cd528b9f1c7))
* **card:** subtitle template resolution + POS session layout + detail-to-center routing ([6b8460f](https://github.com/Patricoaa/ERPGrafico/commit/6b8460f9b57b71b1ec9708307df486d2701fa4b6))
* cascade all header overflow to centerDetail, reserve metric exclusively for progress ([a3c2448](https://github.com/Patricoaa/ERPGrafico/commit/a3c24488b89701bc2cc1f864c3940d6cc6662388))
* **checkout:** bg-card on service compliance card, validate delivery date ([a7bd067](https://github.com/Patricoaa/ERPGrafico/commit/a7bd067516e7429ea220d391d42e6de6fb0bd2dc))
* **cmyk-border:** add static conic-gradient fallback for browsers without [@property](https://github.com/property) support ([03c7902](https://github.com/Patricoaa/ERPGrafico/commit/03c7902b303e27031d3e3e2cb4cb431a1928d728))
* **cmyk-border:** keep static fallback as separate [@layer](https://github.com/layer) base rule so minifiers keep it ([0e1f1fd](https://github.com/Patricoaa/ERPGrafico/commit/0e1f1fdb3c371d35efb4164c596ea958fa076456))
* CmykRing wraps blue circle at same position instead of hiding it ([f2709ae](https://github.com/Patricoaa/ERPGrafico/commit/f2709aef1c33fe2c7001c7c14776c844916c3bfa))
* complete column translations for all manual views ([6cfb915](https://github.com/Patricoaa/ERPGrafico/commit/6cfb91549f7163d04561e8c6180643b1f1cc8c89))
* **contacts:** add card icon, role icons next to name, and role chips in trailing ([a3e13fb](https://github.com/Patricoaa/ERPGrafico/commit/a3e13fb50bd46c15e958f78fd1a1c62d0e1b361a))
* **contacts:** add POST handler to partner_transactions endpoint ([e458faf](https://github.com/Patricoaa/ERPGrafico/commit/e458faf17e41552529483c9426c978aca5148de3))
* **contacts:** align roles between list/card and drawer views ([4241b03](https://github.com/Patricoaa/ERPGrafico/commit/4241b03ce888175bc455598a6cb7867f529fc62d))
* **contacts:** compute paid-in transfer ratio before saving TRANSFER_OUT ([e90b981](https://github.com/Patricoaa/ERPGrafico/commit/e90b9817bdce58cd78dc9a65add5fd334dc12fc4))
* **contacts:** correct equity transfer accounting and paid-in transfer ([4254b32](https://github.com/Patricoaa/ERPGrafico/commit/4254b32e3835c9f320681231022140525c29f135))
* **contacts:** remove credit field from all surfaces, replace role chips with avatar icons, add name/tax_id fields ([5a0ff62](https://github.com/Patricoaa/ERPGrafico/commit/5a0ff62403f2cfe76569a0f7823c5aab719c6815))
* **contacts:** resolve NameError in equity_transfer and equity_reduction ([3256d45](https://github.com/Patricoaa/ERPGrafico/commit/3256d4579aa085f1bd47c527f93a1d6b2a8273fe))
* **contacts:** resolve per-partner receivable account for journal entries ([ad19d92](https://github.com/Patricoaa/ERPGrafico/commit/ad19d92887650f40ce61bef39e3d97a3c58309c1))
* **contacts:** resolve per-partner social account for Capital Social postings ([6698319](https://github.com/Patricoaa/ERPGrafico/commit/66983191f27e50985aff9503fe359b0468f42e6b))
* **core:** use get_or_create for Locations in setup_demo_data ([ebd5a24](https://github.com/Patricoaa/ERPGrafico/commit/ebd5a24475523eafc51993cbd263d56614e08520))
* CostCalculatorDrawer paneles usan toda la altura con fillContent ([c3a0d05](https://github.com/Patricoaa/ERPGrafico/commit/c3a0d058e59b486813d080bec3bd3f61358884d6))
* **data-table:** add overflow-hidden to embedded wrapper so bg clips to rounded corners ([de37a73](https://github.com/Patricoaa/ERPGrafico/commit/de37a73789769a67d6d7f21c29ffb96e29193a38))
* **data-table:** fix header/cell column misalignment in embedded variant ([955fc8b](https://github.com/Patricoaa/ERPGrafico/commit/955fc8b3a7e5424a609bc2c07d01cbc6b3a0f9cb))
* **data-table:** fix header/cell column misalignment in embedded variant ([cd0cbe9](https://github.com/Patricoaa/ERPGrafico/commit/cd0cbe9cf9a271d087305a18409429df3bcc47e0))
* **data-table:** hide border on embedded variant when rendering custom views ([de2a786](https://github.com/Patricoaa/ERPGrafico/commit/de2a78651518696858f093ca9885debcfc956e90))
* **data-table:** include pagination inside embedded border, add bg-background to header and pagination, compact header padding ([265530d](https://github.com/Patricoaa/ERPGrafico/commit/265530d27c50eca7a4e09b85fe96e4e0089910bc))
* **data-table:** move embedded border to table+pagination wrapper, outside toolbar ([563eb92](https://github.com/Patricoaa/ERPGrafico/commit/563eb92f5d949fa67f257b3988649e0f05536f98))
* **data-table:** move rounded-t-sm from thead to table element for proper header bg rounding ([9134ec0](https://github.com/Patricoaa/ERPGrafico/commit/9134ec0ec626936587b01a673cc4baedf1c4294a))
* **data-table:** move scroll to inner div, remove from Table container for sticky header ([a423a89](https://github.com/Patricoaa/ERPGrafico/commit/a423a896cb2ee0223589d72d12d546c5548c8945))
* **data-table:** remove clip-path, add rounded-t-sm/rounded-b-sm to header/pagination for proper rounded bg corners and sticky header ([8862050](https://github.com/Patricoaa/ERPGrafico/commit/886205010a5af24dfffc6d99991140c49b14fadc))
* **data-table:** remove overflow-hidden from embedded inner div so sticky header works ([17973d9](https://github.com/Patricoaa/ERPGrafico/commit/17973d9d38b87f8ad5cdb3183c4414752bbb137f))
* **data-table:** replace overflow-hidden with clip-path on embedded wrapper to unblock sticky header ([c862c23](https://github.com/Patricoaa/ERPGrafico/commit/c862c232fe259e5abac938ac97f978929194e5d2))
* **data-table:** revert border-sm to border for embedded variant ([68a17e1](https://github.com/Patricoaa/ERPGrafico/commit/68a17e152a09c72a678a93d6b62f37b2b62dfc08))
* **data-table:** split embedded header into separate div outside scroll area for proper rounded bg and scroll isolation ([039c44a](https://github.com/Patricoaa/ERPGrafico/commit/039c44a158829df35a77f103f4c10f2d79ac1710))
* **data-table:** use border-sm for embedded variant ([1eba03b](https://github.com/Patricoaa/ERPGrafico/commit/1eba03b9c37360f409f02bc8289bbd9520e03a67))
* **data-table:** use raw <table> in embedded to remove intermediate overflow-x-auto div, fixing sticky header ([c54f606](https://github.com/Patricoaa/ERPGrafico/commit/c54f60624104d1fcb1ad57e068a15aea1452285c))
* **datatable:** merge embedded variant header/body into single table for column alignment ([55ced96](https://github.com/Patricoaa/ERPGrafico/commit/55ced9685e74fc37a51a0bf48a8dd9a26a091960))
* **DataTable:** scrollbar confined to body rows, not header ([8c285e8](https://github.com/Patricoaa/ERPGrafico/commit/8c285e8f5b5a0fa8ae71b288e151769ea0a83ffa))
* **DataTableToolbar:** conditional right group render to let search fill width ([e795a2d](https://github.com/Patricoaa/ERPGrafico/commit/e795a2d2bbb6dd094f4cfd077072f365cae8859b))
* **demo_data:** expand demo generation with historical POS settlements, purchases, and fix related services ([a2e9e88](https://github.com/Patricoaa/ERPGrafico/commit/a2e9e8878892788c84a648bd640a9c5e0195ee4a))
* **demo:** add UoM display fields to setup_demo_data ([c9399e6](https://github.com/Patricoaa/ERPGrafico/commit/c9399e6f7c2aa528f62a43f845e39e99f344724c))
* **drawer:** content and activity sidebar now fill full drawer body height ([1b8562a](https://github.com/Patricoaa/ERPGrafico/commit/1b8562a09119de2d8129c2a2b7978fec7443dfae))
* **drawer:** correct embedded right/left alignment by removing sheet.tsx base offsets ([5664988](https://github.com/Patricoaa/ERPGrafico/commit/56649882af1cf7dfab6c38362fa4b78072e45732))
* **drawer:** embedded right-side border alignment + AnalyticsPanel scroll ([62ff698](https://github.com/Patricoaa/ERPGrafico/commit/62ff698e5f8414952ebd938d3a95a532ab18fca4))
* **drawer:** fix embedded horizontal drawer alignment and sizing ([b5357b2](https://github.com/Patricoaa/ERPGrafico/commit/b5357b263b749d48c542de7e8eb619d572fcd8b7))
* **drawer:** PartnerLedgerDrawer table fill full drawer height ([2df2c99](https://github.com/Patricoaa/ERPGrafico/commit/2df2c99c2c3dd482028601c8b49a34e2f23c165e))
* eliminate duplicate React keys in DataTable columns across 7 views ([fbdadfa](https://github.com/Patricoaa/ERPGrafico/commit/fbdadfa25aff37fd2406c40b028c9cc83d906252))
* **entity-card:** icon stretches to title+subtitle height to avoid visual drift ([027f4a6](https://github.com/Patricoaa/ERPGrafico/commit/027f4a6d1dece63b8c355db76b68583f78f4bb7d))
* **entity-fields:** key del Map resolvedPlacements usa def.key en vez de fieldKey ([e8a260c](https://github.com/Patricoaa/ERPGrafico/commit/e8a260cb5eccc948727e2fa2cfa1112b6c8251a8))
* **entity-fields:** tag fields prioritize header trailing over subtitle auto-composition ([1d09889](https://github.com/Patricoaa/ERPGrafico/commit/1d0988927b9e5cd4016c203e23d636c6d818578e))
* **entity-fields:** toColumns auto-title + fieldRole fallback for list column ordering ([cadf35a](https://github.com/Patricoaa/ERPGrafico/commit/cadf35a41c7308be94eeb503273447f2d39f6bf1))
* **EntityCard:** title left-aligned in header by overriding DataCell.Code table styles ([aed0dbd](https://github.com/Patricoaa/ERPGrafico/commit/aed0dbd2c232c3cbf76ad580f55111506124ba16))
* equity percentage calculado desde partner_net_equity client-side ([631e31e](https://github.com/Patricoaa/ERPGrafico/commit/631e31e593aea56bd744c3b1548cb28f9132ebf7))
* equity percentage distribuye patrimonio neto, fields usan DataCell props ([7df76dc](https://github.com/Patricoaa/ERPGrafico/commit/7df76dc99aebdc61d7d67e4a3b38aa23f2365173))
* evitar notación científica en format_quantity_display ([0a016ad](https://github.com/Patricoaa/ERPGrafico/commit/0a016ad833458349210ae1408790a50654a81bf2))
* evitar skeleton de card innecesario en vista analytics ([1d74fae](https://github.com/Patricoaa/ERPGrafico/commit/1d74faedcf06a51a99e315e94fad5bb0599235fe))
* exclude auto-generated status column when manually injected in view ([eaa3f64](https://github.com/Patricoaa/ERPGrafico/commit/eaa3f64159f4b22fb7ff3be42e8793531f40493c))
* expander bg-transparent + sub-table noBorder ([7271343](https://github.com/Patricoaa/ERPGrafico/commit/72713437d5312a30036547d482a584c2cd4af958))
* extract .results from paginated serverFetch in 5 server pages ([cf32a32](https://github.com/Patricoaa/ERPGrafico/commit/cf32a328a9b14623781ea6ee1e75d04f716fe65e))
* **fields:** buildSubtitleOrder skips absent candidates within each slot ([4733a94](https://github.com/Patricoaa/ERPGrafico/commit/4733a94b7cac6c6e35fa7f3ca274b8f9ed1741a3))
* format x-axis dates per granularity in partner evolution charts ([18eb424](https://github.com/Patricoaa/ERPGrafico/commit/18eb424be8ad8bc4f61a9f00d353df5fd5a57404))
* getSubtitleExcludeKeys mirrors auto-composition to prevent duplicate center header fields ([4d95e44](https://github.com/Patricoaa/ERPGrafico/commit/4d95e4420a2b1b05c70253efe5c60935ea23b6f1))
* **hr,inventory,treasury:** forward date_from/date_to filters to backend ([f3ae283](https://github.com/Patricoaa/ERPGrafico/commit/f3ae283297f909edd9969ac9fc46e7ebf9c651ff))
* **hr:** correct RUT DVs in demo employees and add HR permissions for operators ([669bc21](https://github.com/Patricoaa/ERPGrafico/commit/669bc210bcb7362f66585a26af010ee01f982ca6))
* **hr:** employee card — remove AFP prefix, add icon, fix skeleton footer ([1d9131b](https://github.com/Patricoaa/ERPGrafico/commit/1d9131b4b445866415783e85d29f3c27f81d66e7))
* **hr:** fix destructuring mismatch in EmployeeClientView column definitions ([505ed01](https://github.com/Patricoaa/ERPGrafico/commit/505ed01425c0ce6b3408303476571209c724a99d))
* **hr:** resolve payroll posting errors (gross_salary + ternary formulas) ([3ea0d56](https://github.com/Patricoaa/ERPGrafico/commit/3ea0d5613de658697db8f4ec6d05baa6c831caf4))
* **hr:** use 'salary' keyword (not 'sueldo') in currency narrowing regex ([f312645](https://github.com/Patricoaa/ERPGrafico/commit/f312645057390849c6a98134308262ba59e0a958))
* **idempotency+pos:** agendar purge TTL 24h y autenticar WS de POS con JWT ([f124fb4](https://github.com/Patricoaa/ERPGrafico/commit/f124fb4373cab8c6882f11376ed333a6b21c0144))
* **inventory:** add PageSectionHeader to counts page ([af227e3](https://github.com/Patricoaa/ERPGrafico/commit/af227e38366640d39bfbd877f33cc8d930eb7a84))
* **inventory:** align detail drawer layout with PartnerLedgerDrawer pattern ([5827f42](https://github.com/Patricoaa/ERPGrafico/commit/5827f42131366afe4ad9cb47e852e5f53bfc1d3f))
* **inventory:** correct Type enum logic and add return detection in bulk_create interceptor ([0c6d470](https://github.com/Patricoaa/ERPGrafico/commit/0c6d470679543b970aa520c2834b42f7f230dbc6))
* **inventory:** create units and categories pages for L4 routing to resolve 404 ([2874e74](https://github.com/Patricoaa/ERPGrafico/commit/2874e7418e88e7db39a3692b04a433fce09b55ea))
* **inventory:** disable ghost column toggle in drawer DataTable, column visibility via UnifiedSearchBar dropdown only ([5ee07cb](https://github.com/Patricoaa/ERPGrafico/commit/5ee07cbc4d6ab020f4c51da54c497a902c27e6bc))
* **inventory:** fix AttributeError current_stock in get_insights stock_history ([9c9fb99](https://github.com/Patricoaa/ERPGrafico/commit/9c9fb99508a9a3e16c451867e1d5f4b54a0d62cc))
* **inventory:** fix dropdown visibility, input updates, decimal display, and muted button ([de68a7a](https://github.com/Patricoaa/ERPGrafico/commit/de68a7aa6c3dd9e265229c50c50f7e1bdd5c6190))
* **inventory:** fix fallback locations for PRODUCTION and ADJUSTMENT ([ed28112](https://github.com/Patricoaa/ERPGrafico/commit/ed28112651d304aa33adec277dd5964740cbaab9))
* **inventory:** fix flow chart and Kardex table drawer actions ([9b3608e](https://github.com/Patricoaa/ERPGrafico/commit/9b3608e391ea0409afd12adf36add678d66ac15e))
* **inventory:** fix invalid valueFormat 'currency' for Nivo bar-chart, use '$,.0f' ([d581f2d](https://github.com/Patricoaa/ERPGrafico/commit/d581f2da174ceceb3e6cc9746e2e0e287c0974dd))
* **inventory:** fix product filtering and hide table toolbar ([cdd1af1](https://github.com/Patricoaa/ERPGrafico/commit/cdd1af12438afc183a558965fe30e87294d4b581))
* **inventory:** fix TypeScript errors and lint issues in InventoryCountClientView ([f9f7562](https://github.com/Patricoaa/ERPGrafico/commit/f9f756206aa55225c414cb63c4627b0bbc478672))
* **inventory:** increase category drawer field spacing to match product drawer ([28e32b2](https://github.com/Patricoaa/ERPGrafico/commit/28e32b2a2df5e6488d2885cc5a59bfb812473814))
* **inventory:** move InventoryCount imports to module level to fix NameError ([4b0525d](https://github.com/Patricoaa/ERPGrafico/commit/4b0525d7e9761058c3d78b1f6eae541dc81c4b24))
* **inventory:** open stock move drawer from selected item ([e875a53](https://github.com/Patricoaa/ERPGrafico/commit/e875a536e520a634a6d9f350033b66c676622318))
* **inventory:** pass warehouse to InventoryDocumentDetail in apply_count ([06b8da6](https://github.com/Patricoaa/ERPGrafico/commit/06b8da6ec2b8705bec02d807a433340cfce00367))
* **inventory:** product card skeleton without body/footer strip ([c9d9729](https://github.com/Patricoaa/ERPGrafico/commit/c9d9729ebc27233b8f89dd360d3bf73065a1d421))
* **inventory:** purge legacy warehouse/move_type from ViewSets and selectors ([79b6eb0](https://github.com/Patricoaa/ERPGrafico/commit/79b6eb0c62a6427f23657eb0aa45fed132c60109))
* **inventory:** remove 'Código Interno' column and normalize category drawer spacing ([c585ca3](https://github.com/Patricoaa/ERPGrafico/commit/c585ca352382ff136090821097d7772d4f69e9dc))
* **inventory:** remove ad-hoc name column and fix warehouse types ([d3c9f7e](https://github.com/Patricoaa/ERPGrafico/commit/d3c9f7e0d2dd199a215188e6a0364f8d060b5364)), closes [#13](https://github.com/Patricoaa/ERPGrafico/issues/13)
* **inventory:** remove category column, node class overrides and suffix spacing ([3a8be0c](https://github.com/Patricoaa/ERPGrafico/commit/3a8be0ccfe5b15501503c349038fb8cf2cfd7732))
* **inventory:** remove created_at/updated_at from InventoryCount serializer (model has no such fields) ([28295ee](https://github.com/Patricoaa/ERPGrafico/commit/28295eeab9b9b2fc74d87b07b469526cb35497f5))
* **inventory:** remove stale AdjustmentForm reference from StockReport ([acd5c8e](https://github.com/Patricoaa/ERPGrafico/commit/acd5c8ebf9410ca9c63b88650547256aa95f9f3a))
* **inventory:** rename 'Ajuste de Inventario' → 'Conteo de Inventario' in nav header ([655e4e6](https://github.com/Patricoaa/ERPGrafico/commit/655e4e6ae10ad90868d6f58389f695a2bffb6ccf))
* **inventory:** resolve FieldError by using correct field delivery_date for TruncMonth in sales history query ([cfec022](https://github.com/Patricoaa/ERPGrafico/commit/cfec0224d3fa7b24789b1521a0ce171b0b254ad2))
* **inventory:** resolve NotNullViolation in InventoryDocumentDetail bulk_create ([13f9daf](https://github.com/Patricoaa/ERPGrafico/commit/13f9dafc3b5975e43c80676231baf32b6babf412))
* **inventory:** restructure category drawer form with section wrappers ([3c64764](https://github.com/Patricoaa/ERPGrafico/commit/3c64764b5211bd1f4a4e1169619abd582278f975))
* **inventory:** revert premature location assignment in sales/services ([8b16946](https://github.com/Patricoaa/ERPGrafico/commit/8b1694668c7286212febf3017ac9ad0f24bff693))
* **inventory:** stock report view adjustments - default view, product name only, suffix gap, valuation tooltip ([f3ab5d9](https://github.com/Patricoaa/ERPGrafico/commit/f3ab5d9f2bb5bc16b3e656d237a6c61dfdb34ae4))
* **inventory:** sync VIRTUAL location accounts from AccountingSettings ([7356c6c](https://github.com/Patricoaa/ERPGrafico/commit/7356c6c67cfb56aa5ebe04b4697ef142c1581816))
* JE card subtitle shows total_debit + center column wider with truncation ([648a6e1](https://github.com/Patricoaa/ERPGrafico/commit/648a6e10026fda9678bc7fb7a01747a4ae1b8130))
* L4 tabs as 2nd row without pushing title row up ([48c023f](https://github.com/Patricoaa/ERPGrafico/commit/48c023ff57a0ca57ee5e7ac7bf258bb4953867fd))
* L4 tabs push main content down instead of overlapping ([12f3f61](https://github.com/Patricoaa/ERPGrafico/commit/12f3f6181b37b8dabaa3de63bbc20b896ae0a021))
* **layout:** unify ClientView outer wrappers to flex-1 min-h-0 ([fbbfe24](https://github.com/Patricoaa/ERPGrafico/commit/fbbfe2471c99783dc205ef1c5ce6ece54daf92d5))
* ledger drawer 80% height, hide column toggle when search active, actions btn icon-only ([2b60e17](https://github.com/Patricoaa/ERPGrafico/commit/2b60e179ac65b544a0b712113fcaf03cb3fc3bbf))
* **lint:** remove remaining any usage (zero-any) across charts, tables and forms ([52f2704](https://github.com/Patricoaa/ERPGrafico/commit/52f2704ee530205af10236a97b194776d5ce1471))
* **lint:** replace raw tailwind colors with semantic tokens; fix any/hook violations ([83e2d00](https://github.com/Patricoaa/ERPGrafico/commit/83e2d00c869653089c99e586ffd41bebdb030415))
* move VALID_ACCOUNT_TABS to non-client constants to fix server component import ([9955660](https://github.com/Patricoaa/ERPGrafico/commit/995566028b6d454d58668d3dc479a014b9b53bc9))
* **n+1:** phase 2 — 12 deeper N+1 fixes across contacts, billing, sales, production, treasury ([14b141d](https://github.com/Patricoaa/ERPGrafico/commit/14b141d0e96228316e0f486266a34a86251d9930))
* **navheader:** agregar modal={false} al dropdown secundario para que sub-menus anidados sean visibles ([677e53e](https://github.com/Patricoaa/ERPGrafico/commit/677e53eb6324f5db283725e2f3deb10636c3cf7b))
* **navheader:** portear DropdownMenuSubContent para escape overflow del contenedor padre ([cce93a1](https://github.com/Patricoaa/ERPGrafico/commit/cce93a1dbdd4d048a4d71788c7a1d5590b007c37))
* **navigation:** improve module indicator and remove double container styling in dropdown ([6c839f0](https://github.com/Patricoaa/ERPGrafico/commit/6c839f0402156e9a703b42e298404d285f15f44a))
* **navigation:** remove overflow-hidden for dropdown visibility and hide root module text ([d610e2b](https://github.com/Patricoaa/ERPGrafico/commit/d610e2b75adfe65397e754afc316af1825d11704))
* **nivo-theme:** cardLegend translateY 20→48 to sit below X axis ticks ([0aa5135](https://github.com/Patricoaa/ERPGrafico/commit/0aa5135d654712e754c47d3e59edf098b4099bce))
* **partner-ledger:** SUBSCRIPTION should not affect running balance ([8363303](https://github.com/Patricoaa/ERPGrafico/commit/8363303dbb80c642d40148bc0a57f0cf17790ac5))
* PartnerLedger — remove saldo bg, remove concepto col, table fills drawer height ([c738952](https://github.com/Patricoaa/ERPGrafico/commit/c738952c642f8a3f34f82755170709162b3cf12d))
* **partners:** center headers, neutral colors, ContactLink socio, DataCell.Currency money cells, no badge tipo/participacion ([54f1318](https://github.com/Patricoaa/ERPGrafico/commit/54f131848194b78d7354966cc5264cd871cb4dbe))
* **partners:** derive participation % from net equity everywhere ([01266b7](https://github.com/Patricoaa/ERPGrafico/commit/01266b76423571e79b82407d5a52f6eac2925f92))
* **partners:** remove period-count restriction on evolution charts ([cf0d2fc](https://github.com/Patricoaa/ERPGrafico/commit/cf0d2fcbf5c660806653777c6a8d63a226947c1d))
* **partners:** use RadioGroup+RadioCard for resource type selection in wizards ([9a7a900](https://github.com/Patricoaa/ERPGrafico/commit/9a7a9004d47eef088a151208f6cc8a86a6269276))
* **PaymentMethodSelector:** POS account assignment, color contrast, hover ([0510e26](https://github.com/Patricoaa/ERPGrafico/commit/0510e26877f0e04788a072fa6152b38185ac4d34))
* **permissions:** allow safe methods on closed POS sessions ([83355eb](https://github.com/Patricoaa/ERPGrafico/commit/83355eb0502eadef1f16716a52dbc798742f0db4))
* **pos:** add missing 'flex' to multi exit card for horizontal layout ([8a48df5](https://github.com/Patricoaa/ERPGrafico/commit/8a48df527460e5cd979ad933b01d2572209340cb))
* **pos:** add visual feedback for multi-payment mode ([d13b601](https://github.com/Patricoaa/ERPGrafico/commit/d13b60119ef29fc6fdc98e4a8dc1b1019b3aa8eb))
* **pos:** align favorites button and availability badges horizontally in ProductGrid ([e1bdddf](https://github.com/Patricoaa/ERPGrafico/commit/e1bdddfcf671b5f6a3a57f2f1c42ab993b89507b))
* **pos:** align multi-payment card position and size across single and multi modes ([d86d767](https://github.com/Patricoaa/ERPGrafico/commit/d86d767f29e3e2063ae006b8ee2aecfff9ca224c))
* **pos:** connect Pagar en otra sesión button + bg-card styling in POS steps ([e994fd2](https://github.com/Patricoaa/ERPGrafico/commit/e994fd283f1e96fa76fdf5d6349663262e17a4de))
* **pos:** disable slide-to-confirm when partner not selected ([51e7b20](https://github.com/Patricoaa/ERPGrafico/commit/51e7b20f59ed840c9ac20cbbea5dd5e5a3531589))
* **pos:** eliminar referencias a 'Caja' en vistas y modales POS - unificar con 'Sesión' y 'Punto de Venta' ([a128987](https://github.com/Patricoaa/ERPGrafico/commit/a1289879424cfc87a8ef5d0263630beb3c9fb4df))
* **pos:** initialize payment numpad with live total instead of stale paymentData.amount ([91ee515](https://github.com/Patricoaa/ERPGrafico/commit/91ee51539aede85d3f3ce8d3f88e8d16b2a50129))
* **pos:** move Activo badge to right side with X ([9eab6ca](https://github.com/Patricoaa/ERPGrafico/commit/9eab6ca97e79bfac92759122490f97ec8761297e))
* **pos:** move step metadata above icon in checkout header ([8014590](https://github.com/Patricoaa/ERPGrafico/commit/801459091bed5ea8ae089f6c30013e3c53416b38))
* **pos:** only X exits multi mode, no hover on title, single mode matches ([7862bfa](https://github.com/Patricoaa/ERPGrafico/commit/7862bfa6a5c81b266626b77bec666f0038449ce1))
* **pos:** remove card base from multi exit btn, add credito to badges ([d68d44b](https://github.com/Patricoaa/ERPGrafico/commit/d68d44be87123b85c89578a376d36e214a11ebae))
* **pos:** remove grid container styling, bg-primary exit card, normalize credito color ([2b8fc75](https://github.com/Patricoaa/ERPGrafico/commit/2b8fc75d7333fd47be0284484754e2d0dc986253))
* **pos:** remove legacy step migration that broke draft restoration ([49682ca](https://github.com/Patricoaa/ERPGrafico/commit/49682ca713cc3cc3dcb6188c20c5e9610d4bf466))
* **pos:** remove subtitle, add X icon, p-8 on multi exit card ([be262cd](https://github.com/Patricoaa/ERPGrafico/commit/be262cd027097af237ad081336875e1e4afb00c2))
* **pos:** reset approval state on back, remove redundant DTE alert, rounded-sm on credit card ([43dd366](https://github.com/Patricoaa/ERPGrafico/commit/43dd366b16ae7539016d2d81a1d2b9abda2d0d4c))
* **pos:** show global discount button in all checkout steps ([2a53878](https://github.com/Patricoaa/ERPGrafico/commit/2a53878eafe81ac790314397d4e1b7b6ecd03268))
* **pos:** show global discount line in footer only when discount is applied ([eb12b33](https://github.com/Patricoaa/ERPGrafico/commit/eb12b3329471e5b94a26095281afdef82528571d))
* **pos:** unify multi-payment entry/exit into a single differentiated card ([334aded](https://github.com/Patricoaa/ERPGrafico/commit/334adede2bc6720d4a5c48b8ec7bc026ccf15387))
* **pos:** unify withdrawal confirmation modal with ActionConfirmModal pattern ([95f2047](https://github.com/Patricoaa/ERPGrafico/commit/95f204798c10cb0711aa79399354049f3b4d6257))
* **pos:** use live total from props and include total_gross in order lines mapping ([9f986f8](https://github.com/Patricoaa/ERPGrafico/commit/9f986f839ba0caf6b1379c8c14ee4845eb40f749))
* preserve · separator in subtitle templates ([8fac913](https://github.com/Patricoaa/ERPGrafico/commit/8fac9139ea5ffef9000f8a62e42017d6b4a1ae85))
* preserve ReactNode in card subtitle instead of coercing to string ([fd1f5f6](https://github.com/Patricoaa/ERPGrafico/commit/fd1f5f661190100e8a099c3247fe6aa956bebfe6))
* preserve stale data on refetch error across 18 components ([65c755b](https://github.com/Patricoaa/ERPGrafico/commit/65c755bc56d639a4eada576385ae4e87662fcbcb))
* prevent Firefox password heuristic on UnifiedSearchBar input ([43f1e6f](https://github.com/Patricoaa/ERPGrafico/commit/43f1e6fbdb03b6936f9b45b837a02e419702a6d3))
* **productFields:** add cardPlacement for availability (subtitle) and total (header) ([db3a8c5](https://github.com/Patricoaa/ERPGrafico/commit/db3a8c531e1ad86db0e18ee079f3f61ceffc64dd))
* **productFields:** remove isActive field completely ([66748e7](https://github.com/Patricoaa/ERPGrafico/commit/66748e7f7d18fbb735e4c902e9aca788290dc094))
* **productFields:** remove Neto, IVA and StatusBadge from product fields ([bf93e37](https://github.com/Patricoaa/ERPGrafico/commit/bf93e37b0b61e08a301a0e6d7466882965a51741))
* **ProductGrid:** move availability badge back to top-left of image ([113c5b4](https://github.com/Patricoaa/ERPGrafico/commit/113c5b4ee9d53af6f974a90a157b61c954901691))
* **ProductGrid:** move favorite button to right side of info footer ([e336366](https://github.com/Patricoaa/ERPGrafico/commit/e3363666fcbcb72fa49c0c7e4a9af106f881fc27))
* **ProductGrid:** mute favorite icon, no padding, larger size ([54bb344](https://github.com/Patricoaa/ERPGrafico/commit/54bb3440bd0e6c48805fc79fef5ebee75d52768c))
* **ProductGrid:** remove 'Disponible' text from SERVICE/SUBSCRIPTION/CONSUMABLE badge ([9225412](https://github.com/Patricoaa/ERPGrafico/commit/9225412cca71338c935086dd59ffcd6e3ccc67f3))
* **ProductGrid:** restore 'Disponible' badge text, move favorite to info footer ([e2f733d](https://github.com/Patricoaa/ERPGrafico/commit/e2f733d776e10805bc9fbf7e79a5eb45a30dcbb7))
* **profile/partner:** clean saldo/monto styling and link actions to correct documents ([6d0888e](https://github.com/Patricoaa/ERPGrafico/commit/6d0888e8e1f1067df1c40bfbf5bf68c3c7880b94))
* **profile:** add flex-1 min-h-0 to Tabs root to restore height chain ([f5b46ec](https://github.com/Patricoaa/ERPGrafico/commit/f5b46ec9909a332b79c7c6ef09510a7fc55639d5))
* **profile:** add internal scroll to security and partner views ([4be7f87](https://github.com/Patricoaa/ERPGrafico/commit/4be7f87fc74575569f5458b08c4d79d74c8023e7))
* **profile:** add overflow-auto to PartnerProfileTab container for internal scroll ([423ccdc](https://github.com/Patricoaa/ERPGrafico/commit/423ccdc99884a6da41eae64702337a36ed570c02))
* **profile:** align partner profile layout with canonical module pattern ([647a326](https://github.com/Patricoaa/ERPGrafico/commit/647a326d7193bdc6db4ce35217b90e97e5c5536c))
* **profile:** center PieChart label, use arc link labels outside segments ([ef9bae9](https://github.com/Patricoaa/ERPGrafico/commit/ef9bae99d900b53b940f8ff3d56bd9b12ce5f8d5))
* **profile:** compute equity distribution from net equity ([6ab2094](https://github.com/Patricoaa/ERPGrafico/commit/6ab209415bc94f644eda2a42d5f987de3487bc0e))
* **profile:** EmptyState en PersonalTab llena espacio disponible ([57d3ed7](https://github.com/Patricoaa/ERPGrafico/commit/57d3ed7a18743b054211fd04d1186eaea076ecc0))
* **profile:** enable page-level scroll and full-width cards ([bb8b051](https://github.com/Patricoaa/ERPGrafico/commit/bb8b051e1554a20f66f2924eb183c5fa19202dd9))
* **profile:** fix payroll flex chain for full height and remove toolbar left padding ([fa5c68b](https://github.com/Patricoaa/ERPGrafico/commit/fa5c68b959f30fb0324ce86694c2ca23c2166ef4))
* **profile:** PieChart arc labels show partner names instead of percentages ([be23fd8](https://github.com/Patricoaa/ERPGrafico/commit/be23fd8f2198ea9386255fca9d09da35203093f7))
* **profile:** PieChart fills entire Card height via flex-1 min-h-0 ([c3c4aa7](https://github.com/Patricoaa/ERPGrafico/commit/c3c4aa79d30e55a4daabe658dccc58c1bd22d55c))
* **profile:** remove header from PieChart, let chart fill full Card space ([f516b58](https://github.com/Patricoaa/ERPGrafico/commit/f516b58b2d9453be269becc7d8b0cc0288b5664d))
* **profile:** remove inner padding from card wrappers, PageContainer already provides p-8 ([71043f2](https://github.com/Patricoaa/ERPGrafico/commit/71043f21fcf85e0e96303b91ebad325868d7f664))
* **profile:** remove payroll card wrapper, show search toolbar and fill available height ([b5862ff](https://github.com/Patricoaa/ERPGrafico/commit/b5862ffe3afcbaac40cc7ff8bf9aa76d39bfdb7d))
* **profile:** replace plain-text loading with SkeletonShell in profile layout ([91e2d21](https://github.com/Patricoaa/ERPGrafico/commit/91e2d212f7a79d87b8a0a7072225adb2226e8362))
* **profile:** unified page scroll, cards use full available width ([1df9417](https://github.com/Patricoaa/ERPGrafico/commit/1df9417566e1d73d38623a69c229e1cf12e3160d))
* **profile:** use h-full overflow-auto on PartnerProfileTab for proper scroll ([cb19e08](https://github.com/Patricoaa/ERPGrafico/commit/cb19e08e3ac2a504454d59b5b8f84bc404f7deb7))
* **purchasing:** add created_at date filter to unified search ([8f2e642](https://github.com/Patricoaa/ERPGrafico/commit/8f2e6429f41ada661512589014e6b54930a298da))
* **purchasing:** replace hardcoded hex colors with semantic tokens in Analytics Panel ([a009ff2](https://github.com/Patricoaa/ERPGrafico/commit/a009ff27676ce4f48ca83ec68d231c8b55cee7b4))
* **radio-card:** reestructurar layout y limpiar estilos semánticos ([fa054eb](https://github.com/Patricoaa/ERPGrafico/commit/fa054ebcfec81f64ffe2de1e6e8851688ad3619c))
* reduce chip delete button size and remove valueCount from attributeFields ([3e2634b](https://github.com/Patricoaa/ERPGrafico/commit/3e2634bbe2c300d594618e285e37d95fb91706b7))
* remove aesthetic overrides from attribute column DataCell and align create-value button with chip height ([420643c](https://github.com/Patricoaa/ERPGrafico/commit/420643cf57f2deba35cdc48e20a9c503978b972e))
* remove deprecated legacyBehavior from ModuleNavigationMenu Link ([379d727](https://github.com/Patricoaa/ERPGrafico/commit/379d727131cfcc570c5ea49f4fd8e62dd1e50f7e))
* remove phantom footer from card skeletons in POS Sessions and Unbilled Charges ([b378a01](https://github.com/Patricoaa/ERPGrafico/commit/b378a01e14910c3c428a725653d0c5b4438a9975))
* remove Tag icon from attribute name column and disable card subtitle fallback ([463f1da](https://github.com/Patricoaa/ERPGrafico/commit/463f1daefa9e0c53da7f86c5168a4e28f22ad2c9))
* remove updated_at from TreasuryMovementListSerializer (model has no updated_at field) ([de923f0](https://github.com/Patricoaa/ERPGrafico/commit/de923f08aa26f67458d73385b40c30dda4499d8a))
* render chart components instead of config objects in StatCard chart prop ([22c8adf](https://github.com/Patricoaa/ERPGrafico/commit/22c8adf8dce8108b6ba223f47ffeb74ee4984435))
* replace ad-hoc skeleton with contract-compliant loading in partners composition ([4d357f7](https://github.com/Patricoaa/ERPGrafico/commit/4d357f79dcd848ce4874c5522aa1d16c17af2ff0))
* replace nested flex chain with padded scrollable wrapper for inventory count DataTable ([a751dd2](https://github.com/Patricoaa/ERPGrafico/commit/a751dd2ef6c8409a45eab2a5402499b6a35326ce))
* replace toLocaleString with MoneyDisplay/QuantityDisplay/formatMoney/formatQuantity ([b29c13f](https://github.com/Patricoaa/ERPGrafico/commit/b29c13fb0f54601a99f18ab65a9b5ee3a25a54e2))
* resolver 5 warnings de lint ([f042355](https://github.com/Patricoaa/ERPGrafico/commit/f042355b00bf477159e5727f9b33d71155c71c8e))
* restore missing Meta class and get_variants in ProductSerializer ([ec9872d](https://github.com/Patricoaa/ERPGrafico/commit/ec9872db52c7f5c524345cb62ca856af96c2c1aa))
* restore missing method implementations in ProductSerializer ([5669731](https://github.com/Patricoaa/ERPGrafico/commit/5669731e03a33cd3eee6e2e4ee6296762d653533))
* **sales-analytics:** remove invalid valueFormat 'number' en bar-chart ([1f95b65](https://github.com/Patricoaa/ERPGrafico/commit/1f95b6560b087b69ef4b68c5c5dbb99e60a9148e))
* **sales:** align POS session fields with opening_balance and terminal ([2ad9281](https://github.com/Patricoaa/ERPGrafico/commit/2ad9281296f134dba766c3b619b9dcfdf8b4d9b9))
* **sales:** correct POS session card headers, title and loading skeleton ([c541a93](https://github.com/Patricoaa/ERPGrafico/commit/c541a93d0d8ce07899a90adb7e6621a7c8548949))
* **sales:** delegate POS session card positioning to createEntityFields ([03f0e29](https://github.com/Patricoaa/ERPGrafico/commit/03f0e2980c7d1298428859940edbd8bf4bed6830))
* **sales:** drop startAmount from pos session fields ([04e3755](https://github.com/Patricoaa/ERPGrafico/commit/04e37554f6f829f938823d38d96c29836c7e25ed))
* **sales:** unificar terminologia POS - reemplazar 'Caja' por 'Punto de Venta' en UI ([e41f972](https://github.com/Patricoaa/ERPGrafico/commit/e41f972bce21fe61cc16957516a5d9a9bda350ec))
* **security:** add transaction.atomic to idempotency, use get_or_create in permissions ([cdf4aa4](https://github.com/Patricoaa/ERPGrafico/commit/cdf4aa40a2809043c42b44ebc9bbe2fd8f17debb))
* **security:** replace eval() with safe parser, protect SECRET_KEY in production ([54afcf1](https://github.com/Patricoaa/ERPGrafico/commit/54afcf1a60858741827de69c4108fa874f3e4766))
* **security:** wrap search index update in transaction.atomic (DJG051) ([80184ee](https://github.com/Patricoaa/ERPGrafico/commit/80184eebd758e074ef0ccf221ddaae97f81c6545))
* **seed+frontend:** fix compute_rut_dv multiplier and HR page pagination ([fa5a39a](https://github.com/Patricoaa/ERPGrafico/commit/fa5a39ab584832191fba97b373c1e51ea77dd646))
* **seed:** complete purge coverage and sync permissions after seed ([f059270](https://github.com/Patricoaa/ERPGrafico/commit/f059270f96046995b5c04ae583c647d8e79a2b5c))
* **seed:** fund BCO-ESTADO with 0M capital contribution before payroll payments ([3e9a464](https://github.com/Patricoaa/ERPGrafico/commit/3e9a4649f155d4bd02aea24aa1703659ebf57efc))
* **seed:** skip invoice/payment for closed tax periods in multi-month data ([f1dd7d4](https://github.com/Patricoaa/ERPGrafico/commit/f1dd7d4e9dd0bdbfb0206579b9d2699283d45735))
* **seed:** use correct AsignacionFamiliarTramo enum values (TRAMO_A..D) ([b81da6e](https://github.com/Patricoaa/ERPGrafico/commit/b81da6eb341d57b1d6a3cdd5e9afb3aa9aedf418))
* **SessionCloseModal:** use fresh summary data for expected cash in Numpad ([42f23a6](https://github.com/Patricoaa/ERPGrafico/commit/42f23a6037c79ce1840cbe2ebcb1d3f0e565c5ae))
* **settings:** remove overflow-y-auto from UsersSettingsClientView outer wrapper ([4992ef9](https://github.com/Patricoaa/ERPGrafico/commit/4992ef9d60d3fc4526495ef3e6feb07e41df736b))
* **settings:** restore flex chain and scroll in company, HR concepts, and workflow views ([e20f7e2](https://github.com/Patricoaa/ERPGrafico/commit/e20f7e2092367a260b8ad79c15794cbcd685b79d))
* **shared:** auto-resolve entity icon in AutoEntityCard from registry ([567dab6](https://github.com/Patricoaa/ERPGrafico/commit/567dab6eb44294f48527fe8057fdbded0c011ff1))
* **shared:** CmykRing order M-Y-K-C clockwise from 12 ([7bd63f6](https://github.com/Patricoaa/ERPGrafico/commit/7bd63f605667a82aa124e94d407c2ee433f1d661))
* **shared:** derive subtitle field exclusion from registry templates ([50580bb](https://github.com/Patricoaa/ERPGrafico/commit/50580bbcba5d291b17ffc502af3a3e1489934483))
* **shared:** fix restricted import in AutoEntityCard ([8b4160d](https://github.com/Patricoaa/ERPGrafico/commit/8b4160d2d9cf214adb515eb1f166b9612c0bef10))
* **shared:** reorder CmykRing quadrants to match Cart button pattern (M-Y / C-K) ([69375cb](https://github.com/Patricoaa/ERPGrafico/commit/69375cbd9b577d65818297b52cb1a184b8f827fa))
* **shared:** sync StatCard chart variants styling with SectionCard ([134b7fe](https://github.com/Patricoaa/ERPGrafico/commit/134b7fe329ff2b35a155a8510cde2239024dca15))
* **shared:** use unique React key for DataCell.ActionMenu items ([e5b38c3](https://github.com/Patricoaa/ERPGrafico/commit/e5b38c381015d8e931af9fe0b647d722c77526c7))
* **skeletons:** add loading.tsx for 53 client-fetch routes ([db2e502](https://github.com/Patricoaa/ERPGrafico/commit/db2e502e679d02b7bf37ea308f46da8e97724a34))
* **skeletons:** migrate PartnersClientView to usePartners() + add loading.tsx for server-fetch routes ([c4a1598](https://github.com/Patricoaa/ERPGrafico/commit/c4a15986bd5876d621fcb729acf2eb6b40433163))
* **skeletons:** replace early-return skeleton pattern with SkeletonShell wrapper across 14 views ([7fa505e](https://github.com/Patricoaa/ERPGrafico/commit/7fa505e85249f74883dd88a143d0dda67f1389fa))
* **skeletons:** replace Loader2 spinners with SkeletonShell Strategy 4 in 3 modals ([7767ac4](https://github.com/Patricoaa/ERPGrafico/commit/7767ac4a5168653910e0a305a0d4e3033338549f))
* stack L4 tab bar as 2nd row in top bar center zone ([b73b74f](https://github.com/Patricoaa/ERPGrafico/commit/b73b74f49776cc896ba16e915add0d8fdd594e7d))
* **stock-report:** wrap qty values in Decimal for format_quantity_display ([f274142](https://github.com/Patricoaa/ERPGrafico/commit/f27414255c8e54ff6cd57e617aabdddd07f2def7))
* **subscriptionFields:** corrige fieldRole y agrega folio como title ([aca0752](https://github.com/Patricoaa/ERPGrafico/commit/aca0752feabd3f24ef22255af2dd8c42ac68f143))
* **subscriptionFields:** remueve folio, simplifica productName a text ([2bc13b4](https://github.com/Patricoaa/ERPGrafico/commit/2bc13b49f9db4feadb65cf2ea8fbbecb223d5931))
* **subscriptions:** elimina categoryName y corrige layout doble contenedor ([fc7ae19](https://github.com/Patricoaa/ERPGrafico/commit/fc7ae19274dea05c452f4b4f469b407d608205fa))
* **subscriptions:** remueve PageContainer que achicaba la tabla ([8f86ab0](https://github.com/Patricoaa/ERPGrafico/commit/8f86ab0ca84ff059a981cbbbc1b1b2cf5ca2b722))
* subtitle 2 items, 3rd field moves to header ([becb757](https://github.com/Patricoaa/ERPGrafico/commit/becb757927659bd07a89f0f0309de7d008c6df88))
* subtitle cardPlacement not rendering + header role uniformity ([9011741](https://github.com/Patricoaa/ERPGrafico/commit/901174182d96f2e705c6d305d6365f25943d0f42))
* **tax:** use 'Cierre F29' instead of 'Cierre Anual' for F29 declaration entry ([2521648](https://github.com/Patricoaa/ERPGrafico/commit/2521648a7cf93d9a1539cbf37b4a8d08f21b5574))
* **toolbar:** unify horizontal gap to gap-2 in action groups ([7a8355b](https://github.com/Patricoaa/ERPGrafico/commit/7a8355b6622802a72faa7edd8b50817561d40ec0))
* total leaking into subtitle + availability rendering as raw boolean ([9cc8205](https://github.com/Patricoaa/ERPGrafico/commit/9cc8205d7a7a1b0459baef017e442e2e962e7270))
* **treasury:** add flex flex-col to accounts TabsContent for card scrollbar ([ede5f48](https://github.com/Patricoaa/ERPGrafico/commit/ede5f48454855ae129cf295e49188ba341894224))
* **treasury:** add missing subTabs to BankPageHeader and reconciliation pages ([09c5247](https://github.com/Patricoaa/ERPGrafico/commit/09c5247c05b470743a8ca667d98f9889bc0e9c06))
* **treasury:** align subTabs inline with section header title ([7d860b2](https://github.com/Patricoaa/ERPGrafico/commit/7d860b2fd8e9d1f6bb9274ce7fcfdfdcd1273530))
* **treasury:** badge text color inheritance + duplicate Flujo column ([e5cec8b](https://github.com/Patricoaa/ERPGrafico/commit/e5cec8bfd837918be18b4fdb95966e48b96ebf5e))
* **treasury:** merge account_code+account_name into single composite column ([fec9a41](https://github.com/Patricoaa/ERPGrafico/commit/fec9a41c5e7f1a7f03cbc15ee702030a19610299))
* **treasury:** pass UnifiedSearchBar direct to DataTableView to stop DOM prop warnings ([a8e38bc](https://github.com/Patricoaa/ERPGrafico/commit/a8e38bccbc6e82bc439905ebb9646fd7edf2565a))
* **treasury:** remove body/footer from accounts card skeleton ([b9f2432](https://github.com/Patricoaa/ERPGrafico/commit/b9f24329d8f9dc8ab560a7a4c5b92c8bd154fb38))
* **treasury:** sourceDest field type changed from complex to text ([0faa79d](https://github.com/Patricoaa/ERPGrafico/commit/0faa79da06991afc20ef2fe7c1974769702524e2))
* type check errors in field definitions and views ([812cacb](https://github.com/Patricoaa/ERPGrafico/commit/812cacb7a9acf1d8ec9b4700b780b03e7202d1c6))
* **ui:** design review fixes — touch targets, type scale, headings, entity-prefixes api ([4f9b12c](https://github.com/Patricoaa/ERPGrafico/commit/4f9b12c19cf5fefde5990b7b6dcc9e8acea60fae))
* **ui:** enforce h-full chain for analytics charts to prevent height collapse ([6106850](https://github.com/Patricoaa/ERPGrafico/commit/6106850f28b7606556ef42e5e738f010dde9a4d6))
* **ui:** enforce sort button height via inline style, shrink sort icons ([342e145](https://github.com/Patricoaa/ERPGrafico/commit/342e1450200477ee98d2984603aff1a54ceb7dd2))
* **ui:** match pagination typography and padding to table header ([6e31ed7](https://github.com/Patricoaa/ERPGrafico/commit/6e31ed7b2def8a858d7ae0678f4f6b7f8cf7bec2))
* **ui:** match table body background to header and compact cells ([1724fd6](https://github.com/Patricoaa/ERPGrafico/commit/1724fd6ec7baeca7e3308e7a38324f897acbf96f))
* **ui:** reduce table header height to compact size ([09905be](https://github.com/Patricoaa/ERPGrafico/commit/09905bed898a086987ed360b05f3dfd3010b9b13))
* **ui:** remove duplicated action icon in purchasing orders card view ([38163fd](https://github.com/Patricoaa/ERPGrafico/commit/38163fd433dd74bc3d0006641cdd9e1f8405b98b))
* **ui:** unify table column header typography and reduce header padding ([64bb1d6](https://github.com/Patricoaa/ERPGrafico/commit/64bb1d664ef9e80f3e77be3414c5dc957fc37c2a))
* unify subtitle resolution and field exclusion to prevent date duplication in card view ([ade80e4](https://github.com/Patricoaa/ERPGrafico/commit/ade80e4e330e6568bb82e7c98cb94ce029997ff8))
* use display_id as title, let registry generate subtitles ([959b1d6](https://github.com/Patricoaa/ERPGrafico/commit/959b1d6965ec9f8db50c8737887c7ff30965e956))
* use formatPlainDate for date items in subtitle rendering ([9a6dcb5](https://github.com/Patricoaa/ERPGrafico/commit/9a6dcb5a15dd57d395bd0c14d3802050914a4b7c))
* use index-based lookup for employeeFields columns to avoid duplicate 'position' key ([667102f](https://github.com/Patricoaa/ERPGrafico/commit/667102f0dabe18f57370ae81385422f1787f0974))
* **version:** derive version from git tag with file fallback ([c495601](https://github.com/Patricoaa/ERPGrafico/commit/c4956012959ad3a4b0f0d0cdddfa1fa507e93acb))
* widen center column grid from 2fr to 3fr for better header detail layout ([3128098](https://github.com/Patricoaa/ERPGrafico/commit/31280982fccab0791248f6b06a425a7ac0a64306))


### 💅 Styling

* **badge:** CurrencyFlow aesthetic as default for all badges (ADR-0068) ([ace04e5](https://github.com/Patricoaa/ERPGrafico/commit/ace04e589b4a56987e78ae1bffe828210477ff60))
* **data-table:** reduce embedded header padding to py-1 and border-b ([d07ab6a](https://github.com/Patricoaa/ERPGrafico/commit/d07ab6adbccc5f787b83effa481ff15cc5185c55))
* **datacell:** add font-mono + font-semibold to numeric/currency/code/date cells, font-mono + tracking-tight to secondary, add dynamic size/intent/weight props to all data primitives ([f02dfe1](https://github.com/Patricoaa/ERPGrafico/commit/f02dfe1bc8dd2b2e23aa9a4c624055b7c20ffd37))
* **design-system:** consolidar design system — ADR-0070 primary K100, mono JetBrains bundleado, sistema de densidad ([f6c2672](https://github.com/Patricoaa/ERPGrafico/commit/f6c2672d19ab9d0c8d5db8554482ff17d641f506))
* **entity-fields:** drop auto bold on title cells, header zone goes semibold ([1b5b939](https://github.com/Patricoaa/ERPGrafico/commit/1b5b939debd66ee239d4a68a3cd43d725046d646))
* **fields:** mark metadata/context fields as secondary type ([a7c29f6](https://github.com/Patricoaa/ERPGrafico/commit/a7c29f65fbc486b0067e588ff1ea03b689a122bd))
* increase L4 tab bar horizontal padding to px-8 ([9d95678](https://github.com/Patricoaa/ERPGrafico/commit/9d95678fdebfce3ce2965990f79bff9048eaf4d2))
* **inventory:** make product insights charts flex to fill available height ([95d0512](https://github.com/Patricoaa/ERPGrafico/commit/95d05127f4872c89202294b72a9762d0272ca660))
* **lint:** resolve low-effort eslint warnings and type errors ([6b816d3](https://github.com/Patricoaa/ERPGrafico/commit/6b816d3bd91ec0e09501860c7fdd483568a1fcd6))
* normalize DataTableView indentation to match file conventions ([60b72f3](https://github.com/Patricoaa/ERPGrafico/commit/60b72f31f83df2a853f53cf3ac740c4d97fb7938))
* proportional icon size in modal header, consistent button heights in Numpad ([c238b7c](https://github.com/Patricoaa/ERPGrafico/commit/c238b7ce15c867dbb86d8196e80913c9918c55a2))
* **task-inbox:** rounded-sm + full-width en elementos internos ([89b898d](https://github.com/Patricoaa/ERPGrafico/commit/89b898d5509fcd4dcba0085cc227731675432eff))
* **task-inbox:** tab strip full-width como las cards ([752d2be](https://github.com/Patricoaa/ERPGrafico/commit/752d2be30a342da94edf73a046332f5572e6b8be))
* **theme:** change primary color to Vercel black ([4e30400](https://github.com/Patricoaa/ERPGrafico/commit/4e30400cdfc5f7089b9afe6480381f17a4e64c35))
* **treasury:** render tipología as secondary cell and drop italic placeholder ([c562f3d](https://github.com/Patricoaa/ERPGrafico/commit/c562f3deed593f46f8164d206e2d660ef883e0eb))

### [0.2.3](https://github.com/Patricoaa/ERPGrafico/compare/v0.2.2...v0.2.3) (2026-07-10)


### 🚀 Maintenance

* **inventory:** backfill locations for all legacy moves (Phase 3.3) ([11db07f](https://github.com/Patricoaa/ERPGrafico/commit/11db07f20edb51148db38e8af247934555184be3))


### ✨ Features

* **inventory:** add Location model and dual-write fields (Phase 3.1 & 3.2) ([fe7c0e9](https://github.com/Patricoaa/ERPGrafico/commit/fe7c0e94a2bdd0545589dd83eff66414b60b3826))
* **inventory:** drop legacy move_type/warehouse fields, enforce Location model (Phase 3.5) ([8e9b880](https://github.com/Patricoaa/ERPGrafico/commit/8e9b88087c749c6a2d7e0ead16c27a0101f497aa))
* **inventory:** Phase 4 - Universal Accounting Engine via Location.account ([fbd4808](https://github.com/Patricoaa/ERPGrafico/commit/fbd48084c829f2be60ac859876680e899e54c928))
* **inventory:** refactor stock calculations to use locations (Phase 3.4) ([8d9907e](https://github.com/Patricoaa/ERPGrafico/commit/8d9907ee4a07fd69ef3da3080ff1b942ceb6336a))
* **inventory:** update frontend/serializers for Location model — Origen/Destino UI (Phase 3.6) ([1b4fafd](https://github.com/Patricoaa/ERPGrafico/commit/1b4fafd48dd22266cc799991af7930098e1d3b3c))
* **ui:** add dynamic option support to SingleSelectFilterDef ([422dd7b](https://github.com/Patricoaa/ERPGrafico/commit/422dd7bff630440a6ae445ac1ef24974b23dfcda))
* **ui:** migrate remaining prefix filters to dynamic single select ([17718a8](https://github.com/Patricoaa/ERPGrafico/commit/17718a8ad68c6bb309feb6162d79af46f5cc9310))


### 🐛 Bug Fixes

* **core:** update setup_demo_data to use InventoryDocument + confirmar_documento ([0063a92](https://github.com/Patricoaa/ERPGrafico/commit/0063a9284b1696e7b3da7ae0e8a211a5f75aabfc))
* **inventory:** purge legacy move_type and warehouse from services, tests, and models (Phase 3.5 cleanup) ([7cd85d1](https://github.com/Patricoaa/ERPGrafico/commit/7cd85d17082b4019017915dac5fc5b7ad7d59330))

### [0.2.2](https://github.com/Patricoaa/ERPGrafico/compare/v0.2.1...v0.2.2) (2026-07-10)


### 💅 Styling

* corner CmykRings to xs in PrepressPanel and ProfileSidePanel ([f2c7c57](https://github.com/Patricoaa/ERPGrafico/commit/f2c7c57b40345efb66350e0a1f069883d3f92a31))
* expand CmykRing xs to 12px, add 2xs at 8px for corners ([ac35a4e](https://github.com/Patricoaa/ERPGrafico/commit/ac35a4e85c3af249408e55185bd9f4d580a57d7d))
* remove decorative CmykRing from 404, reduce corner rings to xs ([39ec4ee](https://github.com/Patricoaa/ERPGrafico/commit/39ec4eec9fd6fe4d07c955ee2117bf0a9a50fde2))


### 🐛 Bug Fixes

* **inventory,treasury:** corregir inmutabilidad de movimientos de inventario en setup_demo_data y servicios del backend ([dd8a2f8](https://github.com/Patricoaa/ERPGrafico/commit/dd8a2f8c47d7c9bc396c2511b10808976d74f50f))
* **inventory:** resolve UnboundLocalError in adjust_stock by moving StockMove import to function start ([1b175f6](https://github.com/Patricoaa/ERPGrafico/commit/1b175f6caac18f66320f08778dbced0ee758ff3c))
* **MultiSelectFilterItem:** guard against undefined activeParams ([ac6ec45](https://github.com/Patricoaa/ERPGrafico/commit/ac6ec45ab9390e64ab10924f8b161244594ea61b))
* **sales:** convert billing_status from toggle to multi-select ([c153be5](https://github.com/Patricoaa/ERPGrafico/commit/c153be55535aee8d68bd4baa6727ce779f73bd96))
* **SearchBarMenu:** dynamic height based on content, viewport-relative max ([ebfafab](https://github.com/Patricoaa/ERPGrafico/commit/ebfafabe4ecaf83ad41f0026bcdab981a4bc9a89))
* **SearchBarMenu:** increase max-h to 80vh for more breathing room ([e39cd06](https://github.com/Patricoaa/ERPGrafico/commit/e39cd06a2b3718412ca7351ae0b790a1bcca1ed5))
* **treasury:** corregir error de indentación en card_service.py ([fb74c6e](https://github.com/Patricoaa/ERPGrafico/commit/fb74c6e5b339968df7f1cc752f14374348d3b6f8))
* **UnifiedSearchBar:** chip format and input clear on suggestion select ([4a6f93c](https://github.com/Patricoaa/ERPGrafico/commit/4a6f93cb3e6adcee2f2125cebb86db74f70f46cf))
* **UnifiedSearchBar:** icons, ringcmyk checkboxes, multi-column multiselect, dedupe title ([aac98ef](https://github.com/Patricoaa/ERPGrafico/commit/aac98eff5b44ee91790029c8c8344bce2d2aeaed))
* **UnifiedSearchBar:** open dropdown on bar click (not only chevron) ([e242a6d](https://github.com/Patricoaa/ERPGrafico/commit/e242a6d34747687d944d9157e15c6fbb1c58ba7a))
* **UnifiedSearchBar:** remove stopPropagation on input click ([f30ebe1](https://github.com/Patricoaa/ERPGrafico/commit/f30ebe110e36c8cd202ac112e4db86bfbbb9f1e6))
* **UnifiedSearchBar:** separate chevron trigger, always opens filter menu ([1f17acc](https://github.com/Patricoaa/ERPGrafico/commit/1f17acc34bb4ab6ad0a5f175c5f9e9c6ebe20026))


### ⚙️ Refactors

* consolidate CmykRing usage — ContactCardGrid uses Checkbox, DataTable owns dock header ([fd035fc](https://github.com/Patricoaa/ERPGrafico/commit/fd035fca4ed1e317c948927673625815997a5c22))
* **inventory:** Etapa 3 - Operaciones internas refactorizadas a InventoryDocument y Stock ([aa8f930](https://github.com/Patricoaa/ERPGrafico/commit/aa8f930e7be79178fed6d2650cd598fd2c773961))
* **inventory:** inmutabilidad en backend y migracion completa a documentos de inventario en frontend ([4dc8b55](https://github.com/Patricoaa/ERPGrafico/commit/4dc8b55705fe7d87339a486454e805c74c6b1559))
* **inventory:** migrate production and purchasing modules to InventoryDocument ([a2590c8](https://github.com/Patricoaa/ERPGrafico/commit/a2590c8e8bdbde2731bbfcda78aaa293704c16c3))
* **inventory:** unificar vistas de recepciones y despachos en documentos de inventario centralizados ([3e583d1](https://github.com/Patricoaa/ERPGrafico/commit/3e583d1a5fe2b8a0b150c24095d4bc4f49a62b75))
* **MultiSelectFilterItem:** replace inline grid with accordion dropdown ([9f47991](https://github.com/Patricoaa/ERPGrafico/commit/9f47991402001fe0c7fc7d36e689cc90988e7dcc))
* remove aggregator infrastructure from groupby ([7c874a0](https://github.com/Patricoaa/ERPGrafico/commit/7c874a0c79137979f51b095aafec9b636c4eea1d))


### ✨ Features

* add custom 404 and global-error pages with company branding ([c087a9c](https://github.com/Patricoaa/ERPGrafico/commit/c087a9c7a38d98396be05498e3f30214fb17bfb0))
* add custom date range calendar and 'Esta semana' preset to date filter ([52d071c](https://github.com/Patricoaa/ERPGrafico/commit/52d071c9c9ad0771a3069f78a728c8dc79112237))
* **inventory:** Etapa 2 - Motor documental y confirmacion de inventario ([8d3deba](https://github.com/Patricoaa/ERPGrafico/commit/8d3deba9a88e8e51f266f44c5acfb959664b6f40))
* **inventory:** implement Stock table, InventoryService and transitional sync for stage 1 ([dd46722](https://github.com/Patricoaa/ERPGrafico/commit/dd4672248099e2b8ae6a34aa20ddff8b04f9f01d))
* Phase 0 + Phase 1 UnifiedSearchBar migration ([c9c2542](https://github.com/Patricoaa/ERPGrafico/commit/c9c25420e860764f9d470caff4eb967ce98cb0ef))
* Phase 2 UnifiedSearchBar migration - migrate 3 views without segments ([5be5cb0](https://github.com/Patricoaa/ERPGrafico/commit/5be5cb0385ba254a4958b6a54882a03449e9b8c4))
* Phase 3 UnifiedSearchBar migration - migrate 7 views with segments ([f57f4db](https://github.com/Patricoaa/ERPGrafico/commit/f57f4db9cb84be16e26443590297205d77817b2f))
* Phase 4 + Phase 5 UnifiedSearchBar migration - all remaining views ([1e4ae32](https://github.com/Patricoaa/ERPGrafico/commit/1e4ae3238e1fead4926c5233c65bf5d7a10ab2dc))
* **sales:** add date range filter for creation date in search bar ([59040e0](https://github.com/Patricoaa/ERPGrafico/commit/59040e07e935f70f961162360b70db37d42dbea3))
* **unified-search:** implementar UnifiedSearchBar tipo Odoo 19 con dropdown 2 columnas, búsqueda por campos, multi-select y chips ([27e9095](https://github.com/Patricoaa/ERPGrafico/commit/27e9095adebf4831e02340da37522449c8a34dbc))


### 📚 Documentation

* replace SmartSearchBar+SegmentationBar contracts with unified-searchbar.md ([f6fe0d0](https://github.com/Patricoaa/ERPGrafico/commit/f6fe0d0dc5e026e331d08b8c2f0c6deab0c16fe6))

### [0.2.1](https://github.com/Patricoaa/ERPGrafico/compare/v0.2.0...v0.2.1) (2026-07-08)


### ⚡ Performance

* fix deep N+1 queries in sales, accounting, and contacts modules ([14dabb3](https://github.com/Patricoaa/ERPGrafico/commit/14dabb3343d006caf7b635db8e3b45c1c6ba8db5))
* fix N+1 in billing — use prefetched data in get_lines and get_related_documents ([305bc5b](https://github.com/Patricoaa/ERPGrafico/commit/305bc5b78579cb4093b0b5c38e232569133e7048))
* fix N+1 in hr module — rewrite PayrollListSerializer aggregations to in-memory Python ([8a136e4](https://github.com/Patricoaa/ERPGrafico/commit/8a136e4a88ca7c37f0f6e97ae52cd316b2d865cb))
* fix N+1 in inventory StockMoveViewSet and ProductSerializer.get_active_bom_id ([9fe554d](https://github.com/Patricoaa/ERPGrafico/commit/9fe554d9cd17b7dcf93e4abb27a5c01eb4eb747a))
* fix N+1 in production — outsourcing_status, lines_count use prefetched data; BOM ViewSet prefetches lines ([d8dd72a](https://github.com/Patricoaa/ERPGrafico/commit/d8dd72a6d812f835dc4b398d41a35fbd1073030b))
* fix N+1 in purchasing — rewrite PurchaseOrderSerializer methods to use prefetched data in memory, add prefetch to ViewSets ([04019e3](https://github.com/Patricoaa/ERPGrafico/commit/04019e38ce63a9b27b29eb0016f5eead70fe45f7))
* fix N+1 in treasury — add deep prefetch_related and select_related for TreasuryMovement, BankStatement, POSSession, and BankStatementLine ([054249b](https://github.com/Patricoaa/ERPGrafico/commit/054249b86693bde1a3b9dda2b2acd8fdd72e1126))


### 🧪 Testing

* **accounting:** agregar prueba para inicializacion perezosa de años fiscales ([66f6931](https://github.com/Patricoaa/ERPGrafico/commit/66f693150723bc43f3ae7026972d574b9025a7f2))
* **accounting:** agregar pruebas de integracion para cierre y apertura de año ([c31c2a6](https://github.com/Patricoaa/ERPGrafico/commit/c31c2a65ee6ff97fa8edc8063f8609c4ed75efff))
* add 9 rollback tests for Phase 0 transaction safety fixes ([4be7333](https://github.com/Patricoaa/ERPGrafico/commit/4be7333f14630b309ddcee9b3b7ef0dd14bdfed0))
* Add N+1 performance test suite and fix DRF assertion errors ([31b1da6](https://github.com/Patricoaa/ERPGrafico/commit/31b1da6564c12b6ca8ae61eff34ba28abe3e2a79))
* fix test infrastructure — configure in-memory sqlite, caching, celery, channels and prevent deadlocks ([e562d3c](https://github.com/Patricoaa/ERPGrafico/commit/e562d3cd278236ebba8623dee2a51d81623b6d5e))


### 💅 Styling

* **accounting:** anclar drawer del wizard de cierre a la izquierda ([3a1e6de](https://github.com/Patricoaa/ERPGrafico/commit/3a1e6dee7bdcc0c1d612fdd73f36d31e3965cb23))
* ajustes estéticos en UI de tesorería y componentes compartidos ([a8db020](https://github.com/Patricoaa/ERPGrafico/commit/a8db020749cd81bf50bcb2292bd4209e681a02c5))
* alinear estética ReportToolbar con SegmentationBar ([2381664](https://github.com/Patricoaa/ERPGrafico/commit/2381664e1b0ff5513e7fa2c05e55da59f3578124))
* apply shadow-card shadow-black/5 border border-border/50 to card containers ([c8f8889](https://github.com/Patricoaa/ERPGrafico/commit/c8f888991ec15a1537b7556223d655f97afff33b))
* apply shadow-card shadow-black/5 border border-border/50 to ContactCardGrid and PaymentMethodSelector ([469169a](https://github.com/Patricoaa/ERPGrafico/commit/469169af216a1fe22d0f572e2d0d892075ad8781))
* **CartItem:** mismo borde y shadow que cards de logística ([0b9ac0f](https://github.com/Patricoaa/ERPGrafico/commit/0b9ac0fc87d83e9c7ac0c9f72cd12ede8c76ed55))
* center radio buttons vertically against title and description ([0a82b7c](https://github.com/Patricoaa/ERPGrafico/commit/0a82b7cbe664c168adb1fb29f2255c269cdda9a7))
* **contact:** update ContactCardGrid and AdvancedWorkOrderSelector layouts ([f29c2a6](https://github.com/Patricoaa/ERPGrafico/commit/f29c2a690c83b0f9c2ddf83e65f1d9456200b8f7))
* **DomainCard:** Total/Pendiente lado a lado, tipografía más ligera en valores y OC/fecha ([b653e8a](https://github.com/Patricoaa/ERPGrafico/commit/b653e8aca4f7433866fb194bcef9a64aa2b7e567))
* **notes:** fix double border in sidebar and add rounded container to product table ([d38b7ef](https://github.com/Patricoaa/ERPGrafico/commit/d38b7efe06e67350f1f512c8d7215c3872d74014))
* **notes:** normalize table aesthetics to modal context ([eaa35cf](https://github.com/Patricoaa/ERPGrafico/commit/eaa35cf7630aca226f2b8d5ccbc5b7bbddea1a3c))
* **notes:** refine minimal table styling and remove subtotal ([e4eb8fb](https://github.com/Patricoaa/ERPGrafico/commit/e4eb8fbb8068e11c5207c7155c28a3093f15aa8d))
* **notes:** restore compact table variant and remove redundant subtotal ([d2a9f75](https://github.com/Patricoaa/ERPGrafico/commit/d2a9f75e24f13a51fc77fcc93a345fbb69c8d83b))
* **notes:** transparent table containers with thin border separators ([dbbb060](https://github.com/Patricoaa/ERPGrafico/commit/dbbb0606dad013a3acfeb944365fb709de28b745))
* **purchasing:** improve Step0_Supplier and Step1_ProductSelection layouts ([36d90d1](https://github.com/Patricoaa/ERPGrafico/commit/36d90d13abc817fa26c9e999eb9b1463bcdc2f1b))
* **SmartSearchBar:** soften focus/hover ring to rounded-sm ([ad6244a](https://github.com/Patricoaa/ERPGrafico/commit/ad6244ad9272f9146f5fa4b21162acb3987c49a0))
* **treasury:** homologate mini-list styles across overview components ([ef49d0a](https://github.com/Patricoaa/ERPGrafico/commit/ef49d0a9dcbf040e30aa72b09934b713c1dac853))
* **ui:** remove hardcoded bg-background from PurchaseOrderSummaryCard ([85a3edc](https://github.com/Patricoaa/ERPGrafico/commit/85a3edc3299ad6ddbf7db8083dec54bcc148051c))
* **ui:** unify wizard backgrounds to bg-card ([8e0801a](https://github.com/Patricoaa/ERPGrafico/commit/8e0801af8fd847716b9fdd345c41d9c05426779d))
* unificar botones de toolbar y filtros del datatable en tesorería ([39382f7](https://github.com/Patricoaa/ERPGrafico/commit/39382f7ff027da7ecce6377de1332813120bc0cf))
* unificar tipografía del toolbar a text-[9px] font-black ([4dba51e](https://github.com/Patricoaa/ERPGrafico/commit/4dba51e7db7b275fb239ee99044e1661c91c20ef))
* unificar token --border en cards, separators y form sections ([815987a](https://github.com/Patricoaa/ERPGrafico/commit/815987a1af1dbe9cbfe415410c6eca926a860247))
* uniformar borde y sombra en todos los paneles del POS ([c93dc91](https://github.com/Patricoaa/ERPGrafico/commit/c93dc91b41caae8f389931299f6f3e1ada4e0e2a))
* usar variant=ghost en DateRangeFilter para matching con SegmentationBar ([41ead0b](https://github.com/Patricoaa/ERPGrafico/commit/41ead0bb040d31cbab374fc714713a4a6b01d249))


### 📚 Documentation

* **50-audit:** auditoría cancelación/anulación entidades HUB + plan PR A-D ([1591d3a](https://github.com/Patricoaa/ERPGrafico/commit/1591d3a84b73258d50867170626a158f2cb48b27))
* **adr:** normaliza frontmatter de 4 ADRs outliers ([bd5ebb7](https://github.com/Patricoaa/ERPGrafico/commit/bd5ebb78082824bcb77c995f9735a86b9d0d1283))
* agregar especificación visual de reportes POS X/Z ([ba93bdf](https://github.com/Patricoaa/ERPGrafico/commit/ba93bdf45db8550777cd10c374fbc7131842a24d))
* align component-row-actions contract with actual actions prop pattern ([e1cc9d3](https://github.com/Patricoaa/ERPGrafico/commit/e1cc9d3cd75308ef6100e993848b07d514bf3a51))
* **component-button:** elimina inline status/last_review redundante ([8f795cb](https://github.com/Patricoaa/ERPGrafico/commit/8f795cb297ac8ef8bbcad87ad647aa7688d409c9))
* corrige contradicción add-selector.md vs backend-apps.md + completa signal registry + agrega cross-app contracts, shared patterns y enforcement de views≤20 ([914219c](https://github.com/Patricoaa/ERPGrafico/commit/914219c890742f619755c05183a9af81a7e4f016))
* corrige Fase 1 de auditoría — frontmatter, contradicciones, rutas absolutas, stray line numbers ([ebc68bc](https://github.com/Patricoaa/ERPGrafico/commit/ebc68bcbc1a3deb618a54f8bf1ab455b4844ea17))
* corrige Fase 3 — typografía, headings, ortografía ([e8aa431](https://github.com/Patricoaa/ERPGrafico/commit/e8aa43191199097ec14658e0639f17275affb805))
* **entity-identity:** update for centralized EntityPrefix backend+API system ([1290661](https://github.com/Patricoaa/ERPGrafico/commit/129066105ded5b9aca01ba337ebe26e478e257f1))
* fix workflow transition invariant to use simple_history ([b49d6d3](https://github.com/Patricoaa/ERPGrafico/commit/b49d6d3a071321199ae8870e58dca715d415fa7c))
* **lang:** unifica idioma a inglés en docs mayoritariamente en inglés ([a4e4370](https://github.com/Patricoaa/ERPGrafico/commit/a4e43704636834a905093e821b51704696ed9744))
* mark audit 5.3 (ORM queries en serializers) as resolved ([3ae137f](https://github.com/Patricoaa/ERPGrafico/commit/3ae137f51d78dae304cf01503c315d911ae41a66))
* mark audit 7.1 (cross-app serializer imports) as resolved ([bbe49d2](https://github.com/Patricoaa/ERPGrafico/commit/bbe49d2d55880bff2649a1ebf3ad98f4d59e0eca))
* mark audit 8.1 ([@transaction](https://github.com/transaction).atomic) as resolved ([1698f5c](https://github.com/Patricoaa/ERPGrafico/commit/1698f5c7592ba35c247ade62afd027ac6c6956cf))
* mark sections 5.1 and 5.2 as resolved in compliance audit ([035f34c](https://github.com/Patricoaa/ERPGrafico/commit/035f34c2115b97b6bf5e20f880be02393ca1ca90))
* mark staleTime violations as resolved in audit document ([e7d874a](https://github.com/Patricoaa/ERPGrafico/commit/e7d874a818fef9dbacc9991262ad3b14cdabc2cd))
* phase 4 — low-priority issues (B-01 through B-06) ([e631c65](https://github.com/Patricoaa/ERPGrafico/commit/e631c655ed9fa6fd2704749fe0805bad574f0f6d))
* **playbooks:** completa frontmatter en 9 playbooks ([36e543d](https://github.com/Patricoaa/ERPGrafico/commit/36e543def82c409f5cf7e1855be19887d8e97ab3))
* resolve AR-4, AR-5 and AR-6 regarding rate limits, filter params and beat playbook ([8bc095f](https://github.com/Patricoaa/ERPGrafico/commit/8bc095f45a8b0f95a8aa62203ecf25b214b751b8))
* sync api contracts and celery playbook with codebase reality ([1ddf03a](https://github.com/Patricoaa/ERPGrafico/commit/1ddf03acd64b7675f61870ab23fdd86bca97e761))
* **testing:** corrige entrada duplicada en tabla What to test ([ee62fee](https://github.com/Patricoaa/ERPGrafico/commit/ee62fee61d987ba919cc8328c67e7e10b51c24bf))
* **typography-scale:** documentar font-heading en header de tabla (línea 89) ([52b2df6](https://github.com/Patricoaa/ERPGrafico/commit/52b2df699dedd7960d490a22243f658f7fdc228f))
* update ADR 0049→0050, state-map, and fase-6 for CreditLine refactor ([ee184a8](https://github.com/Patricoaa/ERPGrafico/commit/ee184a85343e6ec4a40f3b4627bd5edb8ac02374))
* update playbooks to use the new BackgroundJob unified model ([05dc246](https://github.com/Patricoaa/ERPGrafico/commit/05dc246904b5d2904b80f73409b442b81970d684))
* update searchbar-decision and add segmentation-decision contract ([07a3372](https://github.com/Patricoaa/ERPGrafico/commit/07a33721bd12d50c242d8cf8b3cf6647b2ccabf0))
* update staleTime tiers in hook-contracts.md ([12f8333](https://github.com/Patricoaa/ERPGrafico/commit/12f8333d1cc1d3679de017175ea68cbaed5a26bd))


### ⚙️ Refactors

* **accounting:** Fase 5 - centralizar logica de cash pool en Account model ([06117d7](https://github.com/Patricoaa/ERPGrafico/commit/06117d717b1f87bb32d83dfce397bf1653bd6e9b))
* **accounting:** remover validacion de checklist de cierre de backend ([42d5948](https://github.com/Patricoaa/ERPGrafico/commit/42d5948c6de1a30bd6b50466b0d19bb4775aebea))
* **accounting:** simplificar wizard de cierre ([8125019](https://github.com/Patricoaa/ERPGrafico/commit/812501984e1179504ed26b4c98ac416c218abf94))
* **accounting:** unificar diseño visual del paso resultado economico ([7ca0ddc](https://github.com/Patricoaa/ERPGrafico/commit/7ca0ddce07e48c169fd937ca95430fcc5c36376a))
* **accounts:** eliminar cuentas contables por defecto innecesarias ([f77b42b](https://github.com/Patricoaa/ERPGrafico/commit/f77b42bd8ceb28da7d380f9f5630a434f8ba2a11))
* **AddChargeModal, BillChargesModal:** migrate to notched LabeledInput/LabeledSelect, fix error handling ([cbc32ff](https://github.com/Patricoaa/ERPGrafico/commit/cbc32ffde53dacd34f0a3367fcd4d4173f014052))
* **AnalyticsSegmentation:** estilo visual consistente con toolbar/segmentation ([b18a786](https://github.com/Patricoaa/ERPGrafico/commit/b18a786a1f4c89e548fb3d4697c1ad8f2c767c02))
* **backend:** architectural audit fixes — selectors, service layer, N+1, view slimming ([2b49da3](https://github.com/Patricoaa/ERPGrafico/commit/2b49da3912d6ea2124940fd9e48f426cb506aa7b))
* **backend:** use EntityPrefix enum in UniversalRegistry registrations ([d1b3f74](https://github.com/Patricoaa/ERPGrafico/commit/d1b3f742b4566c59ecac49fb7437b8c89cf35126))
* **backend:** use EntityPrefix in model display_id properties ([7593a93](https://github.com/Patricoaa/ERPGrafico/commit/7593a93b4f52b6e7fc2c82de31bbfc49d8f2af14))
* **billing,purchasing:** align checkouts visually with Notes wizard ([b08356a](https://github.com/Patricoaa/ERPGrafico/commit/b08356ae708cae3a814b6403bf6b2760c5824b2c))
* **billing:** use EntityPrefix in DTE strategies and Invoice display_id ([10d0424](https://github.com/Patricoaa/ERPGrafico/commit/10d0424e7b66e220768a39050b996e37e58e7a44))
* botón avatar vuelve a solo avatar, dropdown label con avatar + rounded-sm bg-muted alineado con iconos ([f1ba774](https://github.com/Patricoaa/ERPGrafico/commit/f1ba774596d02d4d92ec25cb58740ede86b952ec))
* **CardPendingChargeDrawer:** migrate to notched LabeledSelect/LabeledInput, remove raw Label/Select/Input/Textarea ([b6d03bd](https://github.com/Patricoaa/ERPGrafico/commit/b6d03bd3108626783e126482d370fb9cc96c2b10))
* **cards:** encapsular patrón en [@utility](https://github.com/utility) card-base + unificar --border ([0040d85](https://github.com/Patricoaa/ERPGrafico/commit/0040d8534c99b19c8b8c6c85920ca85e08f1382a))
* **charts:** centralize chart styling in shared wrappers ([54c8b99](https://github.com/Patricoaa/ERPGrafico/commit/54c8b99453093bf5bc0f32adc94f65c41ac51e11))
* **charts:** mejorar estética premium de gráficos circulares ([c90a35a](https://github.com/Patricoaa/ERPGrafico/commit/c90a35a0d9fdd3e0b66dea6ecd0614c47ff5c85c))
* **charts:** remove all per-feature aesthetic overrides for consistency ([4297d00](https://github.com/Patricoaa/ERPGrafico/commit/4297d00698e3ce5051a29983b6d11bbeb4bbd210))
* **checkout:** enforce LabeledContainer for RadioGroup options across all wizards ([a5a8368](https://github.com/Patricoaa/ERPGrafico/commit/a5a8368c61525d710d4dfc5818ea79cb1550b8c9))
* **CombinedPeriodCard:** remove redundant date, improve typography, standardize buttons ([de4bc88](https://github.com/Patricoaa/ERPGrafico/commit/de4bc8803fc511496fc925478c3edd45ff4cffe2))
* **compras:** RangeSegment en Popover con label en trigger ([e9dd209](https://github.com/Patricoaa/ERPGrafico/commit/e9dd20988b43ad7bd9fced2325841789a2a5bf58))
* **contacts:** migrate 9 view methods to ContactSelector ([8fb5430](https://github.com/Patricoaa/ERPGrafico/commit/8fb5430f2e0be838e31af05c6fda3bb78b4d8d87))
* **contacts:** use RadioCard for commercial prefs and roles ([7cfc99f](https://github.com/Patricoaa/ERPGrafico/commit/7cfc99f22d17ab8c1c758fc1ed68006e22dd474c))
* convert tabs segmenters to dropdown and replace faceted filters with SegmentationBar ([9cbe747](https://github.com/Patricoaa/ERPGrafico/commit/9cbe74786c0c38e5b7a7f22b36284c7afc214fc1))
* convertir 12 paginas ad-hoc a server component + cliente delgado ([855b93a](https://github.com/Patricoaa/ERPGrafico/commit/855b93a02d7159cc259d866a6b7f8bdc1e182766))
* **core:** wrap celery .delay() calls in transaction.on_commit() to prevent race conditions ([6b56afb](https://github.com/Patricoaa/ERPGrafico/commit/6b56afbe8107a2c0375f421bb4c0a9e245a5613b))
* **DataTablePagination:** usar estética borderless de toolbar en botones de paginación ([fa18372](https://github.com/Patricoaa/ERPGrafico/commit/fa18372f5dfc40a11037236f9e2f4be621f75ac4))
* **domain-card:** adopt EntityCard.Header standard icon/title/subtitle props ([c0911a1](https://github.com/Patricoaa/ERPGrafico/commit/c0911a1833a0a62d06a77ba3aac5d1df08bbba79))
* **DomainCard:** icono sin bordes, contacto arriba/OC fecha abajo, totales al body ([6519c87](https://github.com/Patricoaa/ERPGrafico/commit/6519c87e2e7b9487698adcb89b8205bb5a408f7a))
* **drawer:** centralizar header boilerplate en hooks compartidos ([518254c](https://github.com/Patricoaa/ERPGrafico/commit/518254c19eb9c0f82a74b32e87ad7cce63eea6bf))
* **drawers:** migrate 8 entity drawers to useDrawerIdentity (Grupo A) ([6bb2900](https://github.com/Patricoaa/ERPGrafico/commit/6bb2900db319abfa4266ed8fed7681cc824778b9))
* **drawers:** mover botón de impresión de title a headerActions ([86b8258](https://github.com/Patricoaa/ERPGrafico/commit/86b8258b2ab266b86bbef86dce11c553b5b85083))
* eliminar capitalizes_purchase_tax, routing IVA via strategy accounts ([94938dd](https://github.com/Patricoaa/ERPGrafico/commit/94938dd2190b7ea675d02776401ae88d12217fa7))
* eliminate all hardcoded prefix strings across backend ([5a8ea35](https://github.com/Patricoaa/ERPGrafico/commit/5a8ea3509803d64d3a015a4452042f1654d48ff9))
* **entity-card:** move actions prop from Root to Body ([28847fc](https://github.com/Patricoaa/ERPGrafico/commit/28847fc9e5dc11e02ec2446fd662e6680331a6d3))
* envolver SmartSearchBar en contenedor h-9, barra a h-7; reemplazar ActionSlideButton por shadcn Button en ToolbarCreateButton ([93de216](https://github.com/Patricoaa/ERPGrafico/commit/93de216dda7b9094178767a1fafacee218e96251))
* **eslint:** cerrar agujeros FSD en no-restricted-imports + script validacion ([1e89b50](https://github.com/Patricoaa/ERPGrafico/commit/1e89b50636594a2a1f2998475c9ad099b83d530a))
* extract complex view logic to selectors and services (GAP A, Phase 2) ([5585987](https://github.com/Patricoaa/ERPGrafico/commit/5585987354667a042e0cf324fc964b3eb560d133))
* extract direct ORM mutations from views to services (GAP A, Phase 1) ([f2c0582](https://github.com/Patricoaa/ERPGrafico/commit/f2c0582945c4ec4899ac3d8403feae5db9653651))
* extract PaymentMethodSelector additional fields outside card ([847bc83](https://github.com/Patricoaa/ERPGrafico/commit/847bc8352c05d2b1d71fcf6e3c57fe7c7938e67f))
* extract view payload parsing/validation to services (GAP A, Phase 2 extended) ([557573e](https://github.com/Patricoaa/ERPGrafico/commit/557573ed01bf271497846cd28a94cb110fd1d7dc))
* extraer ReportToolbar shared y alinear estética con DataTableToolbar ([a7641b8](https://github.com/Patricoaa/ERPGrafico/commit/a7641b84c046446f698f33ff7802b766028bab26))
* **finance:** replicate BS improvements to PL and CF tabs (ReportHeader removed, DistributionBar, dynamic period in PageSectionHeader) ([5c9b73e](https://github.com/Patricoaa/ERPGrafico/commit/5c9b73ea3e403700b23de66d23ceb889ae38d31b))
* **FormTabs:** rename a UnderlineTabs, agregar modo dense, migrar consumidores ([23becb9](https://github.com/Patricoaa/ERPGrafico/commit/23becb9b48796dc900b60562ee60302cb5a68c6c))
* **frontend:** apply industrial design by replacing native buttons with Shadcn UI Button ([bf9edfd](https://github.com/Patricoaa/ERPGrafico/commit/bf9edfda35dd82996c9cc3250d5d3fd50b0179f7))
* **frontend:** centralize entity prefix usage in drawer identity and all feature drawers ([5f40746](https://github.com/Patricoaa/ERPGrafico/commit/5f40746623efea110c111cf4e4246031afe95957))
* **frontend:** centralize entity prefixes, consolidate formatEntity functions ([bda0849](https://github.com/Patricoaa/ERPGrafico/commit/bda08499612af6f574a23d4affe8f6bc53095749))
* **frontend:** migrar y estandarizar uso de DataTables según contratos ([8e4d167](https://github.com/Patricoaa/ERPGrafico/commit/8e4d1671ddcac0206958ac483d07a185e5cff27d))
* **frontend:** migrate Phase 1 framer-motion entry/hover animations to CSS ([60bab9f](https://github.com/Patricoaa/ERPGrafico/commit/60bab9ffca020463e17d769f2a84941c49be959c))
* **frontend:** migrate Phase 2 exit/spring/AnimatePresence to CSS ([5a01469](https://github.com/Patricoaa/ERPGrafico/commit/5a0146972c48a19c43fd5085abd5fa142f82b2ef))
* **frontend:** tipado de window custom events con constantes exportadas ([546cca5](https://github.com/Patricoaa/ERPGrafico/commit/546cca56691f89b4e8acbeca38cbacfbf033405c)), closes [#15](https://github.com/Patricoaa/ERPGrafico/issues/15)
* **gap-a:** extract business logic from views into services ([115efe4](https://github.com/Patricoaa/ERPGrafico/commit/115efe40888d40fee508871fb406bf2d1dbea720))
* generalizar group-by-date a group-utils con agregadores configurables ([8f934a9](https://github.com/Patricoaa/ERPGrafico/commit/8f934a9d7c92325e23876a8b0b54c91c3ad56b56))
* **hub:** EntityStatsBottomSheet → EntityHubScreen con tabs y API modular ([d9b504f](https://github.com/Patricoaa/ERPGrafico/commit/d9b504f45e8de0f2f2073006dc9d364860c030cd))
* **hub:** remove dead code and unify cancel/annul action flow ([dbacfb1](https://github.com/Patricoaa/ERPGrafico/commit/dbacfb11e215a08e05e56eb83805470477d3bb9b))
* **icons:** derive all entity icons from ENTITY_REGISTRY ([3828569](https://github.com/Patricoaa/ERPGrafico/commit/382856912765c093a9b1078dc1199671c37b1d2f))
* **inventory:** migrate subscription views inline logic to SubscriptionSelector ([1adda00](https://github.com/Patricoaa/ERPGrafico/commit/1adda00771919463ca4094fdc2b215bdecf5f88f))
* migrate CardSkeleton to SkeletonShell Pattern A ([324df28](https://github.com/Patricoaa/ERPGrafico/commit/324df28de231e28e9724efaba55332fa16a86dc1))
* migrate identity-enum to SegmentationBar, add SmartSearchBar+DateSegment to card-statements ([1a549a9](https://github.com/Patricoaa/ERPGrafico/commit/1a549a90e227826150513e16f6ca8c9236b5f443))
* migrate remaining Group 1 hardcoded prefixes + add CPI to EntityPrefix ([87a3ee9](https://github.com/Patricoaa/ERPGrafico/commit/87a3ee92759d2ab7059c0f55ee38e938799696d8))
* migrate StatCards to kpiCards prop on DataTable + aesthetic tweaks ([5f2f02a](https://github.com/Patricoaa/ERPGrafico/commit/5f2f02a37eb38a3413ec150f577d2bd1b4f72158))
* **nombres:** estandarizar sufijos de vistas - ClientView, Report, Dashboard, Detail, Timeline, Layout ([6bf8429](https://github.com/Patricoaa/ERPGrafico/commit/6bf84299654fbbe8ded8aec2ad514002b030b16e))
* **notes:** remove legacy NoteCheckoutWizard and PurchaseNoteModal ([02eb4e0](https://github.com/Patricoaa/ERPGrafico/commit/02eb4e09da878a16975527fd2dea4b05e44ef379))
* **notes:** rewrite SelectModeTable using centralized DataTable ([68aa17e](https://github.com/Patricoaa/ERPGrafico/commit/68aa17e11a0c514fb5485cbe232bfabed2b9604a))
* Phase 2 DRY compliance — invalidateCrossFeature migration, query key factories, column factories ([3f4f3ea](https://github.com/Patricoaa/ERPGrafico/commit/3f4f3ea4f13a16e3f926c22ab093aa3c26271011))
* **pos-report:** migration completa a react-to-print + PDF descargable + caché ([57bb783](https://github.com/Patricoaa/ERPGrafico/commit/57bb783e33371e1b8a4f7178c07d9472cbf85379))
* **pos,orders:** simplify embedded HUB panel, remove metadata, single-phase accordion ([a50bd3d](https://github.com/Patricoaa/ERPGrafico/commit/a50bd3dba31b602898d9aa8b19e0acd203172292))
* **pos:** ajustes menores de color y estilo en paneles POS ([e748d14](https://github.com/Patricoaa/ERPGrafico/commit/e748d146d501fc2bd96076d44d8d886f30c81ea1))
* **pos:** reestructurar jerarquía de colores POS con dot-grid-surface ([1e8fa9b](https://github.com/Patricoaa/ERPGrafico/commit/1e8fa9b85bbfda029726232a6b399ac936df2274))
* **pos:** restructure Cart footer, move checkout buttons, unify card borders ([57a57ad](https://github.com/Patricoaa/ERPGrafico/commit/57a57ad6029ba10bb696d0e2d4cbde16a78cb19e))
* **profile:** alinear con contratos — useQuery, loading.tsx, barrel imports, schema.ts, markLocalMutation ([a04c81e](https://github.com/Patricoaa/ERPGrafico/commit/a04c81e53e4fcab38c404a9e18301f2d7046d53a)), closes [#3](https://github.com/Patricoaa/ERPGrafico/issues/3)
* quitar contenedores envolventes de botones en toolbar, mover Acciones+Crear a fila 2 ([d6faec3](https://github.com/Patricoaa/ERPGrafico/commit/d6faec3b4f4e78fb08aaa80d492040856f980cbf))
* **RadioCard:** remove icons and adjust to use full width grid ([d1a8900](https://github.com/Patricoaa/ERPGrafico/commit/d1a8900d4717e273c3bb9da1bdec6764545ec558))
* remove BulkVariantEditForm V1 unused, rename V2 → BulkVariantEditForm ([1aa097b](https://github.com/Patricoaa/ERPGrafico/commit/1aa097b8c04acaab1ac518bf8d9ba97e28621e35))
* remove hasDrawer field from ENTITY_REGISTRY, add consistency test ([dd14b29](https://github.com/Patricoaa/ERPGrafico/commit/dd14b2995cff3f008fb94feefa365e5c20e3ffb3))
* remove remaining any violations in selectors and zero-any fixes ([788d029](https://github.com/Patricoaa/ERPGrafico/commit/788d0292aa136d80ae9a1b9a92b4883c879f7e50))
* remover Card envolvente en estados financieros para full width ([0169744](https://github.com/Patricoaa/ERPGrafico/commit/016974466d91a8729b0b2112cc0c9c4a51a249ab))
* remover PageContainer anidado en RatiosDashboard y BIAnalyticsDashboard para full width ([851a5f2](https://github.com/Patricoaa/ERPGrafico/commit/851a5f27660989dc89094003c28b0968532a85e7))
* rename donut to 'Composición del Estado de Cuenta' with Cuotas/Cargos slices ([9d0b375](https://github.com/Patricoaa/ERPGrafico/commit/9d0b37556c77a376c35a22702e10393782560f17))
* replace hardcoded prefix strings in workflow and production services ([f95e75f](https://github.com/Patricoaa/ERPGrafico/commit/f95e75fe13b7e9b6e7fe1c2cf2865b9808e04e21))
* reubicar hooks huérfanos de treasury a features/treasury/hooks/ ([3120b19](https://github.com/Patricoaa/ERPGrafico/commit/3120b1932caf8c26e46ad12ba018e0b1574571dd)), closes [#5](https://github.com/Patricoaa/ERPGrafico/issues/5)
* root columnToggle/sortOptions visibility from currentView ([0e3a91a](https://github.com/Patricoaa/ERPGrafico/commit/0e3a91a00a0e59684f81756a903431d2115411b6))
* **routing:** migrate ?tab= query params to deep path segments across all modules ([2dee44e](https://github.com/Patricoaa/ERPGrafico/commit/2dee44ec138b84b988e4962a1a9b4737fc54d2f8))
* **sales:** remove legacy SaleNoteModal, migrate all callsites to NoteCheckoutWizard ([490161a](https://github.com/Patricoaa/ERPGrafico/commit/490161a9f07a529be3f36ba9975978b871f3d0e9))
* **settings:** eliminar 4 campos obsoletos de AccountingSettings ([df62e01](https://github.com/Patricoaa/ERPGrafico/commit/df62e010d95033938fdf89510c3013ddf08a2862))
* **shared/DocumentAttachmentDropzone:** migrate to LabeledContainer notched style ([bebc33c](https://github.com/Patricoaa/ERPGrafico/commit/bebc33cc567d55d243b4d362582ab902937e46ae))
* **shared:** extract WizardStepsSidebar and WizardSummarySidebar ([a72b652](https://github.com/Patricoaa/ERPGrafico/commit/a72b6529381ad57d85dfdd7399ad4b0a9df66d26))
* **shared:** restructure AnalyticsPanel into focused submodules ([a040c7b](https://github.com/Patricoaa/ERPGrafico/commit/a040c7bbb4f750d1ac34050188a6537c49d696bb))
* simplify view policies in ENTITY_REGISTRY ([5940ce0](https://github.com/Patricoaa/ERPGrafico/commit/5940ce043785b544425da3668985f5765ef815d6))
* Slim Views in Billing, Production, and HR modules ([4754476](https://github.com/Patricoaa/ERPGrafico/commit/4754476f1fa46102c0252dd111d0a722d1ab3c8a))
* Slim Views in Contacts module (Delegating logic to Services and Selectors) ([5b0f0ef](https://github.com/Patricoaa/ERPGrafico/commit/5b0f0efd28ce520a9d356f012a1610417c8e9032))
* Slim Views in Inventory module (insights → ProductSelector, generate_variants/check_availability/bulk_clone_bom → ProductService) ([9bfb4cc](https://github.com/Patricoaa/ERPGrafico/commit/9bfb4ccb245483978be7574d4bbd8f68247988df))
* Slim Views in purchasing, accounting, tax, finances, and workflow ([7f76062](https://github.com/Patricoaa/ERPGrafico/commit/7f76062ac77c94959a5763a540a393be2641ff52))
* Slim Views in Treasury and Sales modules (Delegating logic to Services and Selectors) ([caa96c1](https://github.com/Patricoaa/ERPGrafico/commit/caa96c12db9b9db7d3e2359828fb0c064d45bccc))
* **smart-search:** simplify to text + identity-enum only ([15cbaa0](https://github.com/Patricoaa/ERPGrafico/commit/15cbaa06f255784853a7586b9639345cb90ab4ad))
* **StatCard:** remove plain variant, add native interactive hover, strip consumer overrides ([2bb44c4](https://github.com/Patricoaa/ERPGrafico/commit/2bb44c4981ef4e40f5dc04c1393941ec2d854f14))
* **table:** extraer DataTableColumnToggle, eliminar props legacy ([6127baf](https://github.com/Patricoaa/ERPGrafico/commit/6127baf78d187d1a221e3dd36beab0adff3ae758))
* **tax:** migrate TaxDeclarationsClientView from local state to URL-driven drawer pattern ([fa0318a](https://github.com/Patricoaa/ERPGrafico/commit/fa0318a69acab5293e953c06845c016c57696780))
* **toolbar:** unificar tipografía de dropdowns con navheaders (text-xs font-semibold) ([0896ce1](https://github.com/Patricoaa/ERPGrafico/commit/0896ce1f3b9d537ebe508023a5529f150a9fae8a))
* treasury.treasurymovement to card-only ([e0c5a46](https://github.com/Patricoaa/ERPGrafico/commit/e0c5a46a44f474778560e9dade7f50dfc0276b34))
* **treasury:** centralizar selección de pago en PaymentMethodSelector ([f072ab2](https://github.com/Patricoaa/ERPGrafico/commit/f072ab2997140dff2663c75bf84af2bb0fc6df41))
* **treasury:** migrate 14 view methods to selectors/services ([257115d](https://github.com/Patricoaa/ERPGrafico/commit/257115d788030e4e01c79f7c839538a170955e68))
* **treasury:** migrate raw Skeleton to SkeletonShell in 3 views ([27b92b2](https://github.com/Patricoaa/ERPGrafico/commit/27b92b224afeec80636f661db856eb2122294f73))
* **treasury:** mover PaymentDrawer de finance a treasury y usar CashMovementDrawer readonly ([29b1390](https://github.com/Patricoaa/ERPGrafico/commit/29b139093e05b740970a8fabedcf7d1dbb6bc0a2))
* **treasury:** rename centro-bancos → bank-center, DataTable → EntityCard ([e3d6a9c](https://github.com/Patricoaa/ERPGrafico/commit/e3d6a9c1e7a16cbeb26d740589a85f297f7940fd))
* **treasury:** simplificar hub de cargos no facturados a 1 tab + icono en nav header ([2e49855](https://github.com/Patricoaa/ERPGrafico/commit/2e49855c5c2a1c62eda6f26aad7e888b757b713c))
* **treasury:** simplificar panel analytics TC a 1 tab con line chart + donut ([aed7774](https://github.com/Patricoaa/ERPGrafico/commit/aed7774507faf700287a96b059cc230d263be7ff))
* **types:** remove deprecated EnumFieldDef and DateRangeFieldDef ([bed4232](https://github.com/Patricoaa/ERPGrafico/commit/bed42320622210bd70642d8062107fd8fbd27362))
* **types:** remove EnumFieldDef/DateRangeFieldDef, add IdentityEnumFieldDef ([d9abaf6](https://github.com/Patricoaa/ERPGrafico/commit/d9abaf656976da439ededd70339008e01af178da))
* **typography:** eliminar Syne, unificar en Onest como única fuente ([2c26fad](https://github.com/Patricoaa/ERPGrafico/commit/2c26fadf39ead007c043618a2801423af04dfa61))
* **ui:** estandarizar 23 vistas adicionales a h-full flex flex-col ([a5d64db](https://github.com/Patricoaa/ERPGrafico/commit/a5d64db864b49dd693475365c69d2fd9c8cb773a))
* **ui:** estandarizar 34 layouts/pages a h-full flex flex-col ([2720216](https://github.com/Patricoaa/ERPGrafico/commit/2720216111e9dc7036cb682a95d07236e7903e43))
* **ui:** estandarizar div raiz de vistas a h-full flex flex-col ([540aeca](https://github.com/Patricoaa/ERPGrafico/commit/540aeca50918af2efe90f59449ffbf4ddf1ee4fa))
* **UI:** Migrar tablas HTML legacy a DataTable y remover TrialBalanceReport huérfano ([05a96d9](https://github.com/Patricoaa/ERPGrafico/commit/05a96d98a7973796328726cc0be6ba9c4b853789))
* **ui:** migrate native HTML tables to DataTable component ([ffdeca2](https://github.com/Patricoaa/ERPGrafico/commit/ffdeca2ca6439648ac89882d350a86aefafa65aa))
* **ui:** standardize drawer sizes in Accounting, HR & Settings module using formDrawerWidth ([7055e4b](https://github.com/Patricoaa/ERPGrafico/commit/7055e4ba16a3f49a45816d0ac02443f5a94b3db3))
* **ui:** standardize drawer sizes in Purchasing & Inventory module using formDrawerWidth ([688bec2](https://github.com/Patricoaa/ERPGrafico/commit/688bec2590d2f9740864d232ac4628b8b19a6b64))
* **ui:** standardize drawer sizes in Sales & POS module using formDrawerWidth ([421d2be](https://github.com/Patricoaa/ERPGrafico/commit/421d2be76ec30746ade20286f8b03a66195d7471))
* **ui:** standardize drawer sizes in Tax & Billing module using formDrawerWidth ([3e05363](https://github.com/Patricoaa/ERPGrafico/commit/3e05363304665248f410900e42b4764cece312e4))
* **ui:** standardize drawer sizes in Treasury & Finance module using formDrawerWidth ([838ef0a](https://github.com/Patricoaa/ERPGrafico/commit/838ef0a647f39dc09a0d64069009c7b4e3fdaf95))
* **workflow:** agrupación por acciones requeridas ([4d92fe0](https://github.com/Patricoaa/ERPGrafico/commit/4d92fe09c06902fc57ef4a2dc361f9bfdb0ad871))
* **workflow:** cards full-width y nueva agrupación 'credit' ([310374e](https://github.com/Patricoaa/ERPGrafico/commit/310374e9d9d5d49e86285c1793414c20e70f41f1))
* **workflow:** remover agrupación de tareas operativas ([0c68e7a](https://github.com/Patricoaa/ERPGrafico/commit/0c68e7a672cb3359b7286cfff666e534d89f872f))


### 🚀 Maintenance

* commit cambios pendientes ([00a5e98](https://github.com/Patricoaa/ERPGrafico/commit/00a5e982c8609a6818cce97cac54fdb9977007ca))
* **core:** add BackgroundJob migration ([ba021d2](https://github.com/Patricoaa/ERPGrafico/commit/ba021d22a615eed991ef5f17a5a023910edac612))
* **frontend:** fix all type-check and lint errors across finance, accounting, inventory, and shared components ([1fd71c8](https://github.com/Patricoaa/ERPGrafico/commit/1fd71c87d3941f32aa8ec46fffe86174220b32bf))
* **frontend:** linting and type-check mechanical fixes for accounting, inventory, profile, shared components ([c29a461](https://github.com/Patricoaa/ERPGrafico/commit/c29a46128c18d798aa2c0109fefa104976cfb102))
* **migrations:** add purchasing migration 0008 for payment_method_ref field ([4bd6ed3](https://github.com/Patricoaa/ERPGrafico/commit/4bd6ed3b88e5978d2a90da83e5b8a94d199279ed))
* various incremental improvements from previous session ([ccf5a88](https://github.com/Patricoaa/ERPGrafico/commit/ccf5a88b2120077ddb71cc1ca891b6668246b592))


### 🐛 Bug Fixes

* **accounting:** activate JournalItem.clean() validation in save() ([75c3e82](https://github.com/Patricoaa/ERPGrafico/commit/75c3e822ade422d1b9cd8f2ad818e1ef622f0e39))
* **accounting:** allow reopening fiscal year with auto-generated entries ([8b5d05b](https://github.com/Patricoaa/ERPGrafico/commit/8b5d05bb7eefc167f2e6ce57e6512f6c94511484))
* **accounting:** convertir validacion de periodos tributarios a advertencia no bloqueante ([9945e00](https://github.com/Patricoaa/ERPGrafico/commit/9945e003064aa6f512e932a8de9425ca59a59533))
* **accounting:** corregir check_balance usando aggregate SQL en lugar de doble iteracion ([65c2ec6](https://github.com/Patricoaa/ERPGrafico/commit/65c2ec6b8762b9977c617b6fc28ed040ca6a3530))
* **accounting:** corregir checklist eterno y validación de períodos parciales ([a972a53](https://github.com/Patricoaa/ERPGrafico/commit/a972a53ad5168b557e359b091fdede47fa0e3497))
* **accounting:** corregir error 404 al cerrar período anual ([e12b6c4](https://github.com/Patricoaa/ERPGrafico/commit/e12b6c416fecd77c4f4e613fe0994322de0ceed5))
* **accounting:** corregir stale closure en wizard de cierre anual ([aa127eb](https://github.com/Patricoaa/ERPGrafico/commit/aa127eb2d271d0b97782384d8a4b340fad4bfb65))
* **accounting:** crear FiscalYear automáticamente al hacer preview de cierre ([9fb0d9f](https://github.com/Patricoaa/ERPGrafico/commit/9fb0d9f63142a532a32b8de061c9d8a5398596c5))
* **accounting:** fix missing F29 declaration button and add manual accounting period creation ([b544faf](https://github.com/Patricoaa/ERPGrafico/commit/b544faf1a8a5f8ba25c5f52230bb103f0b77e60e))
* **accounting:** habilitar overflow interno en modal de balance de comprobacion ([8ea0ed4](https://github.com/Patricoaa/ERPGrafico/commit/8ea0ed4d2abfe78cb47ef0b92176480a0a78b5a6))
* **accounting:** handle non-paginated response in useAccountSearch ([9e637e6](https://github.com/Patricoaa/ERPGrafico/commit/9e637e6f89ce6b313bfe6ffb87f99cd87ba135f3))
* **accounting:** manejar cierre de año sin movimientos de PyG ([d352621](https://github.com/Patricoaa/ERPGrafico/commit/d352621b0f84e038d77f80b0301196241cc4a6be))
* **accounting:** marcar asientos de cierre y apertura como automáticos ([b56334a](https://github.com/Patricoaa/ERPGrafico/commit/b56334ac332d0473baed371385a42999c92697f5))
* **accounting:** prevent UniqueViolation on settings creation ([9cd756a](https://github.com/Patricoaa/ERPGrafico/commit/9cd756a07fa1f0a78007181fd43fdd618409d560))
* **accounting:** refactor ledger drawer kpis, filters and fix journal entry deletion guard ([eb2544a](https://github.com/Patricoaa/ERPGrafico/commit/eb2544a1de140773c704ffe1ac7739a94320d111))
* **accounting:** return response.data en lugar de response.data.results para endpoints sin paginación ([8e9a0c5](https://github.com/Patricoaa/ERPGrafico/commit/8e9a0c54ea66da8465cdf8c8f6db7903b863119f))
* add [@transaction](https://github.com/transaction).atomic to 3 service methods with multi-table writes ([e364d0c](https://github.com/Patricoaa/ERPGrafico/commit/e364d0ccdfd3690a0a2390e7646bea958d85f3ef))
* add [@transaction](https://github.com/transaction).atomic to create_sale_order_from_pos (audit 8.1) ([ac26a91](https://github.com/Patricoaa/ERPGrafico/commit/ac26a91d241b951714de24ac35b726da08e50d5b))
* add [@transaction](https://github.com/transaction).atomic to create_task ([171fb0d](https://github.com/Patricoaa/ERPGrafico/commit/171fb0dfcaa4dbad8ae17328612242b1a60e8986))
* add explicit staleTime to all useQuery hooks ([8d1685e](https://github.com/Patricoaa/ERPGrafico/commit/8d1685e95540d3152afe199ef2bef117113d46e4))
* add Idempotency-Key header to F29 register endpoint ([00a4943](https://github.com/Patricoaa/ERPGrafico/commit/00a49432ee3ebfdb4ed0dfee9700e65037a0b168))
* add Idempotency-Key header to tax/accounting period close calls ([d209a72](https://github.com/Patricoaa/ERPGrafico/commit/d209a72017acb3e5314121092ac414f85c509b4c))
* add missing AccountingSettings.get_solo() call in F29CalculationService.calculate_f29_for_period ([a18c051](https://github.com/Patricoaa/ERPGrafico/commit/a18c0511bbf657bb8d004cf15bc8835fb096e6d3))
* add missing HR account mappings to populate_ifrs_coa and demo seed display ([799648d](https://github.com/Patricoaa/ERPGrafico/commit/799648d289a5a52b3261f4e49ed0e873796feeba))
* add missing key props in createEntityCardView and createCardGroupView ([a044172](https://github.com/Patricoaa/ERPGrafico/commit/a0441729f3b273881da62baf9cd045f374a52119))
* add missing markLocalMutation to 2 hook regressions (Fase 5 cierre) ([a11808f](https://github.com/Patricoaa/ERPGrafico/commit/a11808fafdacc786c11f2b741b4e213f40badbbc))
* add open_session_from_request and close_session_from_request wrappers in POSService ([aa0e610](https://github.com/Patricoaa/ERPGrafico/commit/aa0e610b606b757c487cafe5baef6dc340f837c4))
* add R2 hostname to next/image remotePatterns in next.config.ts ([80594b2](https://github.com/Patricoaa/ERPGrafico/commit/80594b2da76c4c952b4ae855c98e3c532e425a77))
* add right padding to custom-scrollbar and aggregators to prevent scrollbar overlap ([2d47d18](https://github.com/Patricoaa/ERPGrafico/commit/2d47d18958e2ef006b0a85122148dafd50adf912))
* add scrollbar-gutter:stable to custom-scrollbar to prevent content overlap ([5b0cbd6](https://github.com/Patricoaa/ERPGrafico/commit/5b0cbd6869ab84e7c2d2d28996f37c69a0e0373b))
* agrandar DateRangeFilter dialog de sm a md para que el calendario de 2 meses no se desborde ([3173330](https://github.com/Patricoaa/ERPGrafico/commit/3173330838381cf1ba38246bc8f63f7ce2ab06b4))
* Agregar JournalEntry al return movement en annul_movement y conectar cascade annul ([1fb9b3b](https://github.com/Patricoaa/ERPGrafico/commit/1fb9b3b4c450b3e67cc97019b6012dde0240a65e))
* aislar layout circle con contenedor h-4 w-4 fijo y absolute inset-0 para concentricidad exacta ([721b639](https://github.com/Patricoaa/ERPGrafico/commit/721b639f59f3b7b935b167f09235a7face1d478b))
* **analysis:** remove orphan TabsContent wrappers causing runtime error ([fd71d9a](https://github.com/Patricoaa/ERPGrafico/commit/fd71d9a7fcdf79081b787379ae7fc4ad23ce9f9e))
* **any:** Fase 3 — actions registries (sales + purchasing) ([26f1c83](https://github.com/Patricoaa/ERPGrafico/commit/26f1c83bdf2904a4e7f40e82bba1520acb30c459))
* **any:** Fase 4 — API files + hooks (22 archivos, 0 new errors) ([6bce380](https://github.com/Patricoaa/ERPGrafico/commit/6bce380f58cfc17ed7f721262f3097ba5bd17952))
* **any:** Fase 5+6 — feature components zero-any + ESLint rule promotion ([cdeef23](https://github.com/Patricoaa/ERPGrafico/commit/cdeef239b25764d07e91a4c4259ff07ef225971d))
* **api-imports:** replace direct @/lib/api imports with feature API modules ([8f89def](https://github.com/Patricoaa/ERPGrafico/commit/8f89def4ea82136375fd062eafe9596e22438651)), closes [#4](https://github.com/Patricoaa/ERPGrafico/issues/4)
* **arch:** migrate transaction.atomic from serializers to service layer ([139c22f](https://github.com/Patricoaa/ERPGrafico/commit/139c22fd0e8db583f305979be26d20b819c4357e))
* **audit:** resolve hallazgo 3.1 (zero-any) Fase 1 — shared components ([d2056f3](https://github.com/Patricoaa/ERPGrafico/commit/d2056f3a89d52c55b8b29f34702526c75ce394b0))
* **audit:** resolve hallazgo 3.1 (zero-any) Fase 2 — ContactDrawer cascade ([0ab1ee2](https://github.com/Patricoaa/ERPGrafico/commit/0ab1ee22c5151137c75c5b8aed8949d6bc92bef7))
* **audit:** resolve section 4 naming convention findings ([4670b9a](https://github.com/Patricoaa/ERPGrafico/commit/4670b9aabdb93c979cea00513ab80c7dc4cf2ccb))
* aumentar altura de ActionSlideButton de h-7 a h-9 ([c4bb86f](https://github.com/Patricoaa/ERPGrafico/commit/c4bb86fa0f68f4aa92303e70c257f1006d79cf68))
* **auth:** gate queries on isAuthenticated to prevent 401 race condition ([00483b0](https://github.com/Patricoaa/ERPGrafico/commit/00483b0ff12337eb7144e0705ba1039db66f2f63))
* **backend:** erradicate N+1 in serializers and add mechanical zero N+1 enforcement ([d421b51](https://github.com/Patricoaa/ERPGrafico/commit/d421b5181204b3d3229554b1936fb8643374c473))
* BIAnalyticsDashboard - usar variable con fallback y alinear interface con backend ([8735bc9](https://github.com/Patricoaa/ERPGrafico/commit/8735bc9f08a38a90f1cdff3525134bf6dda8983f))
* **billing:** eliminar initialData roto que causaba paginas vacias en sales/purchases ([5797169](https://github.com/Patricoaa/ERPGrafico/commit/5797169f46eb373afa2c35fffaef728b7c85d1b9))
* **billing:** replace invalid .name attr with str() on sale/purchase order in get_related_documents ([1673f8e](https://github.com/Patricoaa/ERPGrafico/commit/1673f8e6a002f731c5a971db7aca49b9786bbb06))
* **billing:** replace invalid invoice filter with credit_note on SaleReturn/PurchaseReturn ([ad02765](https://github.com/Patricoaa/ERPGrafico/commit/ad027659fa3b575594a825c0a509d4097e4efee2))
* **billing:** replace invalid prefetch_related lines__product with order lines lookup ([03b48b2](https://github.com/Patricoaa/ERPGrafico/commit/03b48b23c10a1261b41d47b39e3ef79dabca9092))
* **billing:** replace invalid related_invoices/debit_notes/credit_notes with adjustments filter ([f18170e](https://github.com/Patricoaa/ERPGrafico/commit/f18170eb86309ebd8fcbf17d445d991d81c1fe7d))
* **billing:** replace invalid select_related fields 'company' and 'partner' with 'contact' ([c73734f](https://github.com/Patricoaa/ERPGrafico/commit/c73734f7c5cfd7c4fb0075a344bae7f91e4755b0))
* **billing:** replace invalid stock_moves relation with deliveries/receipts traversal on SaleOrder/PurchaseOrder ([29a313b](https://github.com/Patricoaa/ERPGrafico/commit/29a313bf3b71ccc6844c1c8601edfbddba81a700))
* **billing:** replace is_purchase attr with purchase_order_id check on Invoice ([89eed6d](https://github.com/Patricoaa/ERPGrafico/commit/89eed6d228a01f2738aa06088c1a35b8c6632838))
* **billing:** restore InvoiceSelector methods lost in refactor ([1525196](https://github.com/Patricoaa/ERPGrafico/commit/15251965bbb5cefb37b9089328c9b5123519cba8))
* borde inferior de métricas solo visible al hover sobre Deuda ([11a305b](https://github.com/Patricoaa/ERPGrafico/commit/11a305bc070cc1e8449622b3dac65c1bf8ec33cc))
* BudgetVarianceView budgets.map error — unwrap DRF paginated envelope per pagination-contract.md ([16aaca9](https://github.com/Patricoaa/ERPGrafico/commit/16aaca9114b9e4132071ff9349ab099590da8447))
* búsqueda global (texto libre) en SmartSearchBar no funcionaba ([f8d6709](https://github.com/Patricoaa/ERPGrafico/commit/f8d6709f05bc6b2edb161ccbaf7d918309892bca))
* cambiar rounded-lg a rounded-sm en dropdown de SmartSearchBar ([772a0aa](https://github.com/Patricoaa/ERPGrafico/commit/772a0aa15a971e280a1c40da1c12d888206a0af9))
* **card:** remove hover background, use solid bg on selected state ([7037bca](https://github.com/Patricoaa/ERPGrafico/commit/7037bcaa0620bbe94bc22a9cb91cb1fbcff7c73a))
* CASH may also have multiple treasury accounts ([2a1eadc](https://github.com/Patricoaa/ERPGrafico/commit/2a1eadc9f70fecf5fc5e5d4f5f4366890fb858c1))
* centrar CmykRing y Minus con inset-0 m-auto para concentricidad real ([937db76](https://github.com/Patricoaa/ERPGrafico/commit/937db760564bf110c5330b294d7aa01647b4022e))
* centrar título y descripción del login ([cdde14b](https://github.com/Patricoaa/ERPGrafico/commit/cdde14b92da72e5983a52f93e4277d54020ca988))
* **checkout:** add fallback for crypto.randomUUID in non-secure contexts ([b476b15](https://github.com/Patricoaa/ERPGrafico/commit/b476b15fb23a7fec38923c96ae12fba3fa935125))
* **checkout:** persistent idempotency key via useRef + 425 retry with same key ([706e2ef](https://github.com/Patricoaa/ERPGrafico/commit/706e2ef72dc8bbb15846d2f0da89b40e27b9062c))
* **check:** usar issue_date como fecha del movimiento de tesorería en receive() e issue() ([0bf7dd3](https://github.com/Patricoaa/ERPGrafico/commit/0bf7dd34cc1e65d77a97505bbb92e45d14932c90))
* close contract gaps 10.5, 10.2, 10.9 (app pages, barrel exports, naming) ([3582c05](https://github.com/Patricoaa/ERPGrafico/commit/3582c05076d93462e28557d08882b80ea35588b7))
* **CmykRing:** conic-gradient CMYK en 4 cuadrantes como rueda de cuatricromía ([b7ba9b2](https://github.com/Patricoaa/ERPGrafico/commit/b7ba9b271744da6d2b7cd70e431d7f23eeedbec1))
* Configure DEFAULT_PAGINATION_CLASS globally in REST_FRAMEWORK ([bd2ad34](https://github.com/Patricoaa/ERPGrafico/commit/bd2ad344726a715c68282c41de5dfb6b0f3de7ad))
* consistencia de icono de modulo entre navbar y ModuleLauncher ([ca3a8d2](https://github.com/Patricoaa/ERPGrafico/commit/ca3a8d2eb8dc2727af2544757fc13a018a611105))
* **contacts:** declare last_sale_date as explicit DateField in ContactListSerializer ([f44a73a](https://github.com/Patricoaa/ERPGrafico/commit/f44a73ac0a4e066a0d6c423ddf6e24b7dd7855a8))
* correcciones masivas de lint backend — F401 F402 F811 F823 E741 E722 F841 + ruff format ([2e0f8dd](https://github.com/Patricoaa/ERPGrafico/commit/2e0f8ddc1477b48c3ab6964feeac3982b254ea23))
* corregir ~140 warnings ESLint y 23 errores no-restricted-imports ([f7a83bc](https://github.com/Patricoaa/ERPGrafico/commit/f7a83bcd653f9d01f66c104c7fa6dcc8a56a8864))
* corregir accesos a monthly_trend y top_customers en BIAnalyticsDashboard ([693192a](https://github.com/Patricoaa/ERPGrafico/commit/693192a4f03343a579bc451a7dfeb5ca4a971ace))
* corregir import de F29CalculationService en services_ext.py ([18aa23a](https://github.com/Patricoaa/ERPGrafico/commit/18aa23a6b2d3680a98bf487447475342cf6f0158))
* corregir URL de imágenes S3 (doble https://) y agregar resolveMediaUrl en componentes faltantes ([49c18c6](https://github.com/Patricoaa/ERPGrafico/commit/49c18c6efa32ee6c4c8dfaa5119442331ccde29e))
* corrige URL stock_moves → moves en useStockMove hook ([d49f2f4](https://github.com/Patricoaa/ERPGrafico/commit/d49f2f458cb1ec7b91f5aa47e4cd46e1cd481f3a))
* cursor-pointer en ToolbarCreateButton y ActionSlideButton; ActionSlideButton a h-7 con wrapper ([4c7a386](https://github.com/Patricoaa/ERPGrafico/commit/4c7a38660d06b1ca8fd83c733bc5e74add8365f9))
* **dashboard:** agregar navigation prop a PageHeader para mostrar selector de módulos ([249ed7d](https://github.com/Patricoaa/ERPGrafico/commit/249ed7d90dce6e0da479d690e2dad84fc3753e9a))
* **DataCell:** text-[13px] → text-sm en Text/ContactLink/Date para cumplir contrato typography-scale (§136) ([a5dcd16](https://github.com/Patricoaa/ERPGrafico/commit/a5dcd166c73cbbf572883c36f285fc1b20d1b8d4))
* **datatable:** add w-full to toolbar wrappers and containerRef to ensure full width ([0279d77](https://github.com/Patricoaa/ERPGrafico/commit/0279d77862f2cf03755577793e9ebd63a9df524d))
* **DataTable:** alinear columnas en variante compact usando subgrid ([7264ead](https://github.com/Patricoaa/ERPGrafico/commit/7264ead440c022ebbc977f96593051fde0a9e337))
* **DataTablePagination:** alinear SelectTrigger y hover de botones con estética SegmentationBar ([30c0a5e](https://github.com/Patricoaa/ERPGrafico/commit/30c0a5e115f49fe7cccacca465a48bd233e0b28d))
* **DataTablePagination:** font-bold → font-black para cumplir contrato typography-scale (§89, §213) ([f968467](https://github.com/Patricoaa/ERPGrafico/commit/f968467ecca725b7a20c3c7b48502ca3891e1088))
* **DataTablePagination:** reemplazar shadcn Select por Button+DropdownMenu como el SegmentationBar ([24871d3](https://github.com/Patricoaa/ERPGrafico/commit/24871d3e2d33e47bf85de1b215ab71633fed784e))
* **DataTableToolbar:** unificar altura de toolbar items a h-9 (SmartSearch, Button Group, createAction) ([2c0e932](https://github.com/Patricoaa/ERPGrafico/commit/2c0e9322e0c52a00620e8490e14dae06dc8f1388))
* date timezone drift — parseDateOnly + useServerDate + backend utcnow fix ([d16d365](https://github.com/Patricoaa/ERPGrafico/commit/d16d36562d8b81f3f270697eec990ef93d464097))
* **DatePicker:** add text-sm text-foreground to trigger button for notched consistency ([6399e23](https://github.com/Patricoaa/ERPGrafico/commit/6399e23ead97781dc410c9fb62dd3055279f6e7a))
* **DateSegment:** añadir botón Limpiar dentro del popover de fechas ([90ca847](https://github.com/Patricoaa/ERPGrafico/commit/90ca8477d8534136b7356292b166fa323cbcd7a2))
* **DateSegment:** parse ISO dates as local-midnight to avoid timezone offset ([f68e711](https://github.com/Patricoaa/ERPGrafico/commit/f68e7115c10fece67850c268e7449f05d4c2a426))
* disable labels on donut chart ([431025a](https://github.com/Patricoaa/ERPGrafico/commit/431025a68eb06ade05dbfb75ead927fafc2f4470))
* disable next/image optimization in ProductImageUpload to bypass remotePatterns check ([429e098](https://github.com/Patricoaa/ERPGrafico/commit/429e098bc4d3145ec1a33811750728e7d0ac816b))
* **domain-card:** add border separator between header and body ([e60a5e3](https://github.com/Patricoaa/ERPGrafico/commit/e60a5e38c5dec2b462394b4f2ec6e795063dfe7c))
* **domain-card:** arrow fantasma visible en hover/focus con espacio exclusivo alineando hub status con totales ([980b728](https://github.com/Patricoaa/ERPGrafico/commit/980b728521b3db39d3f3194d09efd7a22e8a17b0))
* **DomainCard:** match product description typography to header subtitle ([105c98f](https://github.com/Patricoaa/ERPGrafico/commit/105c98f0fef19dd82d3aad643e9344a5c75b104a))
* drawer portal container resolution — useSyncExternalStore replaces useMemo para resolver contenedor post-commit ([a0c68ff](https://github.com/Patricoaa/ERPGrafico/commit/a0c68ffe688cf7b92256ce241011a2e4acc55cef))
* eliminar any types en entity-registry, view-helpers, y consumers — zero-any audit ([92257b5](https://github.com/Patricoaa/ERPGrafico/commit/92257b5699fd4be21193ba66cdda290b3e57c7a9))
* eliminar max-w-6xl en AnalysisDashboard para full width ([872d26a](https://github.com/Patricoaa/ERPGrafico/commit/872d26a7cd1b03f09952446a46541120ae4f2a2c))
* eliminar wrapper div, cambiar inline-flex a flex, reemplazar -z-10 por z-10 en span ([f6ce8fc](https://github.com/Patricoaa/ERPGrafico/commit/f6ce8fcb2bfd326d5ec42f3e533db379c7ff722b))
* **entity-card:** align actions inline with body fields instead of separate row ([9627943](https://github.com/Patricoaa/ERPGrafico/commit/96279434cd6d84acd59f0df66d3db33389876233))
* **entity-card:** ensure trailing sits at far right edge in center layout ([3f22985](https://github.com/Patricoaa/ERPGrafico/commit/3f229851cd822ec5606b83e093e1ebf9be00a960))
* **entity-card:** update Skeleton to match current header layout ([92fb322](https://github.com/Patricoaa/ERPGrafico/commit/92fb3227e8d22f9458013cf0b8b9c40ec71e21e8))
* **entity-drawers:** narrow unknown data to expected drawer prop types via explicit casts ([ce4e639](https://github.com/Patricoaa/ERPGrafico/commit/ce4e6394f76e94f1eba448a2a5ba4a858d12fbcb))
* EntityCard bg-background en vez de bg-card para consistencia con toolbar ([2dd5587](https://github.com/Patricoaa/ERPGrafico/commit/2dd55876cc7e96867eda98a6a0a5fe4cfcf2e37d))
* **EstructuraForm:** move useWatch before early return to avoid conditional hook call ([2fb0484](https://github.com/Patricoaa/ERPGrafico/commit/2fb0484ceb15933b16b78fa57461ca397822adcc))
* export useReopenPeriod from tax hooks barrel ([49283e0](https://github.com/Patricoaa/ERPGrafico/commit/49283e096e91526e5bde800e36a938c7182d5e70))
* fall back from image_thumbnail to image in card view (thumbnail 404) ([078b061](https://github.com/Patricoaa/ERPGrafico/commit/078b06107bdb1a0b16f0fc1d36e9c7f6a9f33bfa))
* **features:** text-[13px] → text-sm en 10 instancias para usar sistema fluido ([df9e239](https://github.com/Patricoaa/ERPGrafico/commit/df9e2393d21fe3a96304a4c3b828f1a7f09e4cee))
* **finance:** reemplazar TabsContent por div para evitar error 'must be used within Tabs' ([98b6f91](https://github.com/Patricoaa/ERPGrafico/commit/98b6f91a6ddf625c5452a7cf6c876cc7d14bfe1c))
* **finances:** corregir TypeError fiscal_year_id en generadores de reportes ([9f8c7b6](https://github.com/Patricoaa/ERPGrafico/commit/9f8c7b6fe76410d89a491c695661fcc448e1a773))
* **fiscal:** move useQuery to useClosingChecklist hook to comply with no-restricted-imports policy ([614fcab](https://github.com/Patricoaa/ERPGrafico/commit/614fcab0e11f093b4e638dbc2e988800e86c4a75))
* **frontend:** add use client directive to useAuditLogs hook ([db0e104](https://github.com/Patricoaa/ERPGrafico/commit/db0e104760161d46996f7d518b37e8ed9b09de39))
* **frontend:** adjust Button variants and sizes to restore transparent backgrounds and fix user avatar clipping ([f873ff1](https://github.com/Patricoaa/ERPGrafico/commit/f873ff1bfeb8950cfcc7decd0316b3e1d4244a51))
* **frontend:** adjust Button variants in cells, datepicker, badge, notched, productgrid, reporttable, and payment view ([ae3e7c9](https://github.com/Patricoaa/ERPGrafico/commit/ae3e7c9d12abf68c4620787bcf4397c0a4945bb1))
* **frontend:** adjust Button variants in production, treasury, and workflow components to resolve unwanted primary background colors ([05e9258](https://github.com/Patricoaa/ERPGrafico/commit/05e925801b451354ccf026142f09588cbf9c6d4f))
* **frontend:** adjust Button variants in ProductSelector and SmartSearchBar to prevent primary background colors and default padding issues ([0556cd8](https://github.com/Patricoaa/ERPGrafico/commit/0556cd8e8193bb13758e541f4de46c3499412671))
* **frontend:** stop deriving table initialSorting from cardGroupBy field ([b7780a1](https://github.com/Patricoaa/ERPGrafico/commit/b7780a1d470f9e3ab6727b4ec867873ec44460cf))
* **globals.css:** notched legend letter-spacing 0.08em → 0.15em para alinear con contrato L2 ([f954866](https://github.com/Patricoaa/ERPGrafico/commit/f9548662480665879bf5b61e88182aec376f2c14))
* guard categoryOptions iteration with ?? [] and wrap createAction in keyed fragment ([7d90ed0](https://github.com/Patricoaa/ERPGrafico/commit/7d90ed0866afc66d4554a78730437d662a483291))
* hide Datos Adicionales section when method has no extra fields ([d1dba84](https://github.com/Patricoaa/ERPGrafico/commit/d1dba84703b8c87287d73002fc76585d4acc89a4))
* **hooks:** agregar markLocalMutation a accounting, treasury, production, orders, settings, finance ([48e7aa2](https://github.com/Patricoaa/ERPGrafico/commit/48e7aa2041498727152d0851b20bdcd2611029a2))
* **hooks:** agregar markLocalMutation a contacts, billing, purchasing ([d947d63](https://github.com/Patricoaa/ERPGrafico/commit/d947d63321a5ea6964be01eeede22c0b7fde4fdf))
* **hooks:** stop exposing raw TanStack error object in hook return types ([956d799](https://github.com/Patricoaa/ERPGrafico/commit/956d7996b67240ecb9abac71965b3a6e560075ad))
* **hr:** log real error in triggerDraftPayrolls catch + uuid fallback ([b38e3ab](https://github.com/Patricoaa/ERPGrafico/commit/b38e3ab3a3e7a32afdddd6c3db2f759af090586a))
* **hr:** send Idempotency-Key header in triggerDraftPayrolls ([7b43b92](https://github.com/Patricoaa/ERPGrafico/commit/7b43b924287bfc749cd0e1269b6d056d053621ad))
* **hub:** align annul icons to Ban and add folio guard to billing ([53fd391](https://github.com/Patricoaa/ERPGrafico/commit/53fd39110db6dedc1e4d0aced41c6a6d57afc3b4))
* **hub:** block annul button when backend would reject and route full_annul to /annul/ endpoint ([6fbba13](https://github.com/Patricoaa/ERPGrafico/commit/6fbba13517757e191fc36ac8d6989cefb7037209))
* **hub:** consistent progress rings, explicit progress values, invoice context fixes ([01f02ea](https://github.com/Patricoaa/ERPGrafico/commit/01f02ea1a0ecfae5fc4bf8eb29e1fdced723311d))
* **hub:** corregir drawers del HUB de mandos y estandarizar referencias auto-generadas ([3fabf14](https://github.com/Patricoaa/ERPGrafico/commit/3fabf141413d28c08c04ab1c3692fc455f20550b))
* iconos mas apropiados para modulo Tesoreria y subtabs ([99cfa0f](https://github.com/Patricoaa/ERPGrafico/commit/99cfa0facd1eec46e819bf5bce3ca9198d9d1aef))
* **idempotency:** deterministic body hash for multipart + fix concurrent check for first execution ([deced33](https://github.com/Patricoaa/ERPGrafico/commit/deced337b6850d01876bcaa6aa37302d6122bcf9))
* **idempotency:** enviar Idempotency-Key desde frontend en register_movement ([2b7a05b](https://github.com/Patricoaa/ERPGrafico/commit/2b7a05b82479b54b69ce6141f2e8fccd8c09b5e8))
* import NoteWorkflow from billing.note_workflow instead of billing.models ([1cc41c3](https://github.com/Patricoaa/ERPGrafico/commit/1cc41c38da161fdef5642e40733d0d4398974320))
* invalid time value en chart axis por datetime de django-simple-history sin date() ([762de9d](https://github.com/Patricoaa/ERPGrafico/commit/762de9d41805770953ae6e30fff8ecb8bbe9f877))
* **inventory:** bulk-annotate pricing to eliminate N+1 in ProductViewSet list ([d6afb05](https://github.com/Patricoaa/ERPGrafico/commit/d6afb0511215c8e71b6c39b286ba4530672fb378))
* isolate donut to billed-only data by aggregating at installment level ([6468491](https://github.com/Patricoaa/ERPGrafico/commit/646849157800c4321f1f58d9cdf628170479a978))
* **LabeledSelect:** error/hint text-[11px] → text-[10px] para consistencia con LabeledInput ([3579e2f](https://github.com/Patricoaa/ERPGrafico/commit/3579e2fb7261cf43492f3bba3fb77cc6e1647243))
* **labels:** add required asterisks and (opcional) to CardPendingChargeDrawer fields ([951a3ac](https://github.com/Patricoaa/ERPGrafico/commit/951a3acd4a78a55d683d7c46d0c9d1a8e3c214eb))
* **layout:** gaps laterales simétricos tras eliminar MiniSidebar ([0777ec3](https://github.com/Patricoaa/ERPGrafico/commit/0777ec36b6b8a78a10030fc20b6b6330e3cf1f62))
* lint triviales — Date.now impuro, unused imports, non-null assertions ([edd8fa5](https://github.com/Patricoaa/ERPGrafico/commit/edd8fa52aee96f3e758ebe54f3fd5166a898b32c))
* **lint:** resolve 19 eslint errors across 17 files ([7833d2f](https://github.com/Patricoaa/ERPGrafico/commit/7833d2fa3e7034c79fde1d08f90b6f34ffa57af1))
* **lint:** resolver error rules-of-hooks y warnings exhaust-deps/non-null-assertion ([56022a1](https://github.com/Patricoaa/ERPGrafico/commit/56022a16d51c115682007087e0e4959ae49e2f88))
* **login:** remove broken import from non-existent core.action_logger module ([5a1d179](https://github.com/Patricoaa/ERPGrafico/commit/5a1d17902e586bb06eea6efb58176b27c84d39d8))
* mapear date_after/date_before en hooks API (Período y DateSegment no funcionaban) ([a8b9a91](https://github.com/Patricoaa/ERPGrafico/commit/a8b9a918e3ff369984c56f1c0d08432017b456f0))
* **MappingConfigDrawer:** add URL deep-linking, fix DataTable variant ([59d64a0](https://github.com/Patricoaa/ERPGrafico/commit/59d64a0ffd7726e028ad19c2149e884cceb6b146))
* migrar boundaries selectors a sintaxis objeto v6 — elimina warning legacy ([419b5b4](https://github.com/Patricoaa/ERPGrafico/commit/419b5b4b4f0b45a7dbfa0b276208851563cf6c0c))
* migrar CheckDrawer.tsx a useCheck hook ([0e50690](https://github.com/Patricoaa/ERPGrafico/commit/0e50690034be15c3d7619c9715c687476487938a)), closes [#5](https://github.com/Patricoaa/ERPGrafico/issues/5)
* migrar UnbilledChargesView.tsx a hook useUnbilledCharges ([c14282e](https://github.com/Patricoaa/ERPGrafico/commit/c14282e8a144c5923d100e37815412877fbf06cb)), closes [#5](https://github.com/Patricoaa/ERPGrafico/issues/5)
* migrate useSalesNotes to Page<T> pattern, fix .filter crash ([3434197](https://github.com/Patricoaa/ERPGrafico/commit/34341978cfa338c813d0052a2b662068012f50dc))
* move modal action buttons from children to BaseModal footer prop ([b4cc633](https://github.com/Patricoaa/ERPGrafico/commit/b4cc633b37b6e831dae947465448b9cb6b181269))
* **mutation:** add markLocalMutation() to 3 treasury hooks ([7a74eb0](https://github.com/Patricoaa/ERPGrafico/commit/7a74eb06079200db7396db8aa9e0f8a2db0915a9))
* **naming:** resolve 55 naming/component-suffix violations ([91d2762](https://github.com/Patricoaa/ERPGrafico/commit/91d27623e3368161e4b44559cef404246dc2b88e))
* **nav:** mover icono al primer nivel del nav header (Tesorería) ([2ecc404](https://github.com/Patricoaa/ERPGrafico/commit/2ecc40491ce03fa2dffbf7b97850c539f2369138))
* **nav:** ocultar dropdown primario cuando no hay tabs ([da5ed72](https://github.com/Patricoaa/ERPGrafico/commit/da5ed7252416986d5c73cd94eb65f2eb485fcfc7))
* **notes/logistics:** normalize camelCase field access in Step2_Logistics ([671ca01](https://github.com/Patricoaa/ERPGrafico/commit/671ca0166555fcbf6cc5e0c62fe48d9714749d44))
* **notes/registration:** remove duplicate Fecha Emisión label above PeriodValidationDateInput ([2db6455](https://github.com/Patricoaa/ERPGrafico/commit/2db64550e1cdd25ce7f6a311dd679be10abc838c))
* **notes:** add hideScrollArea to UnifiedNoteWizard BaseModal to fix full height layout stretch ([d3d7212](https://github.com/Patricoaa/ERPGrafico/commit/d3d7212b20e5731bbd83983930958fe0e74428d2))
* **notes:** resolve logistics step UI bugs ([d0bd20a](https://github.com/Patricoaa/ERPGrafico/commit/d0bd20a5fc6906db8350c3bced48d45e5363beb7))
* **notes:** resolve product undefined and layout constraints ([755262d](https://github.com/Patricoaa/ERPGrafico/commit/755262d576c6ba97ecb552353e4eca9807bc90f1))
* **notes:** resolve TS2352 type assertion errors in Phase 4 adapters ([dcf7a50](https://github.com/Patricoaa/ERPGrafico/commit/dcf7a5076ec6b9468ad959ad2f7374268a1c4482))
* **notes:** use net price for item totals in NoteItemsSummary ([6d3206f](https://github.com/Patricoaa/ERPGrafico/commit/6d3206ffb55dcda03f524e8a7c8853a775cf817a))
* only show paid amount in payment chart, fix axis formatting, add tooltip interactivity ([bc70917](https://github.com/Patricoaa/ERPGrafico/commit/bc709172e7f9e110d7fbb2056d570b85159ae356))
* permitir descripción multi-línea en EmptyState y refactorizar dashboards financieros ([1cf259b](https://github.com/Patricoaa/ERPGrafico/commit/1cf259bad9eeebaa7d54fd7d70beaa9a42685b67))
* **pos-report:** aplicar fallback allocated_to en _update_pos_session ([4b06a0b](https://github.com/Patricoaa/ERPGrafico/commit/4b06a0b283baadb70bf7b934dd8b7aebfc4cf3f8))
* **pos:** bloquear borrado de borrador seleccionado ([cc0e2c0](https://github.com/Patricoaa/ERPGrafico/commit/cc0e2c053e114cb6eab72c89bb601224852819a1))
* **pos:** cambiar boundary a screen en SalesOrdersDrawer para que el drawer de notas de venta se abra correctamente ([cfeccd6](https://github.com/Patricoaa/ERPGrafico/commit/cfeccd6f3c11d498199d55d24b9551eac119c577))
* **pos:** candado de bloqueo visible desde HTTP al abrir modal de borradores ([8cbd5fc](https://github.com/Patricoaa/ERPGrafico/commit/8cbd5fcc33445d47601eced4ac01d6e3261594d4))
* **pos:** change default customer alert from warning to info variant ([e182a50](https://github.com/Patricoaa/ERPGrafico/commit/e182a50e884a049b579d7a13006de096ae3cf521))
* **pos:** corregir layout del grid de productos en POS ([892103c](https://github.com/Patricoaa/ERPGrafico/commit/892103c3482afc629273f007791d39dc67b44eba))
* **pos:** corregir orden de markLocalMutation en hooks de POS ([8b10ac9](https://github.com/Patricoaa/ERPGrafico/commit/8b10ac98b717c0c644a78c769a7b86180588cae3))
* **pos:** overlay de caja cerrada ahora cubre todo el viewport ([3e24c60](https://github.com/Patricoaa/ERPGrafico/commit/3e24c60bd1ebd6f3dfd5d038008e9a4ad41399e2))
* **pos:** pasar pos_session_id como query param al eliminar borrador ([719ad03](https://github.com/Patricoaa/ERPGrafico/commit/719ad0399dd90dc1449b0949a4d9caf3813e1d16))
* **pos:** paso de fabricación visible para todo MANUFACTURABLE + campos mfg faltantes ([abe892e](https://github.com/Patricoaa/ERPGrafico/commit/abe892ee21f923aba10de92cf4a5b69900b23073))
* **pos:** position Sonner toaster at top-left in POS layout ([a569d37](https://github.com/Patricoaa/ERPGrafico/commit/a569d37f250984159727430cda3053b2c93c574d))
* **pos:** remover padding superior excesivo del grid wrapper ([1f6a90f](https://github.com/Patricoaa/ERPGrafico/commit/1f6a90f9ad827b774687b6e7b9c3b40ee11bc075))
* **pos:** resolve products is not iterable error caused by global pagination activation ([aae03c9](https://github.com/Patricoaa/ERPGrafico/commit/aae03c99e4aead90e888758a6e01b77b3831a7c5))
* **pos:** resolver 21 gaps de UX en flujo apertura/cierre ([f7a4c67](https://github.com/Patricoaa/ERPGrafico/commit/f7a4c6762efb8c1083b95faf795a053033a35644))
* **pos:** restaurar campos de stock en listado de productos POS ([91cf40a](https://github.com/Patricoaa/ERPGrafico/commit/91cf40ada0876849243b8bcca6970935fb9b461c))
* **pos:** send Idempotency-Key header in POS checkout ([e053bcf](https://github.com/Patricoaa/ERPGrafico/commit/e053bcf0ab7b5c3900fb1ba6b213d777ffe90efc))
* production_status filter excluye OTs DRAFT ademas de IN_PROGRESS ([9769dce](https://github.com/Patricoaa/ERPGrafico/commit/9769dcee8af1c81f47d3b055a4d1a7abb6c98ea7))
* **production:** add missing get_checkout_files method to WorkOrderSerializer ([0f6ebc5](https://github.com/Patricoaa/ERPGrafico/commit/0f6ebc5bb1e12265974e34b1ea93da49fc43bf08))
* **production:** unwrap paginated API response in useWorkOrderSearch ([1ce104d](https://github.com/Patricoaa/ERPGrafico/commit/1ce104d67fc68939f4808cef6cd5dd00fc08d5da))
* **products:** change product type segment to dropdown ([7f31478](https://github.com/Patricoaa/ERPGrafico/commit/7f31478e564eca30da9289340106014535f73aac))
* **products:** unwrap paginated API response in serverFetch ([ec4bcb3](https://github.com/Patricoaa/ERPGrafico/commit/ec4bcb30f8bcaf94c5d4793673aca2115307c48d))
* **profile:** agregar PageContainer con padding estándar al layout de perfil ([fb7bbd7](https://github.com/Patricoaa/ERPGrafico/commit/fb7bbd76156bec0a3f8e603a7707edbf5d486ad3))
* **profile:** mover fetch de perfil al cliente para evitar 401 sin token en SSR ([7bc51c2](https://github.com/Patricoaa/ERPGrafico/commit/7bc51c202d547b7c6d4d83aa90f0f7f5f4257edf))
* **profile:** render panel permanente con surface dot y ring CMYK ([9f2b0b4](https://github.com/Patricoaa/ERPGrafico/commit/9f2b0b48ae0395b948fa553c63f2f19321778a4e))
* **purchasing:** add idempotency-Key to purchase checkout + fix PaymentMethodSelector account selection ([955cdf4](https://github.com/Patricoaa/ERPGrafico/commit/955cdf4fda2b21492bb10c3a1a1a33599a422754))
* **purchasing:** corregir error 'reduce/filter is not a function' por tipo incorrecto en serverFetch ([3bae195](https://github.com/Patricoaa/ERPGrafico/commit/3bae195e1ba622353b6d7ea636617f8528cb089b))
* **purchasing:** remove dead Note wizard exports from barrel ([3763f18](https://github.com/Patricoaa/ERPGrafico/commit/3763f1823de78be2cfbd3d4e685deafefca5affc))
* **purchasing:** suppress 401 serverFetch warnings in orders page ([80847ec](https://github.com/Patricoaa/ERPGrafico/commit/80847ec2e923c0a40d6ce3b3c323ba64ce0bcde0))
* **purchasing:** undefined uoms crash in Step1_ProductSelection ([3338785](https://github.com/Patricoaa/ERPGrafico/commit/3338785d439e1aa806d729fedcb67bd3fe5123d6))
* race condition in /settings/accounts form initialization + URL query param tabs ([14675fa](https://github.com/Patricoaa/ERPGrafico/commit/14675fa2df19339109fcf8beca573fa2a32e2ed1))
* race condition in axios token refresh and WS stale token on reconnect ([a94a168](https://github.com/Patricoaa/ERPGrafico/commit/a94a168710caec310c59d08ead293b8819ad9a24))
* **RadioCard:** ensure decorative circle is perfectly round ([005a0bf](https://github.com/Patricoaa/ERPGrafico/commit/005a0bfcac1456a7d6cc33b2252e9146d4be8533))
* **radius:** correct 12 radius violations in ContactsClientView render tree ([23022bc](https://github.com/Patricoaa/ERPGrafico/commit/23022bc4b9bf5a0a579bc1029558a1d613f67725))
* **radius:** corregir drifts de border-radius — botones rounded-sm, alerts border-l-[3px], contenedores rounded-md ([866a428](https://github.com/Patricoaa/ERPGrafico/commit/866a4282b0964a5f7867c3bebf5e8f926ed1f52b))
* **radius:** oleada 1 — Treasury — rounded-lg → rounded-md ([7773fd0](https://github.com/Patricoaa/ERPGrafico/commit/7773fd016dbed080c7e6c7358a78b995dbc99175))
* **radius:** oleada 10 — Profile+Creditos+Orders — rounded-lg → rounded-md ([12730ec](https://github.com/Patricoaa/ERPGrafico/commit/12730ecaba3f818604895ccecdb849c5f0854c03))
* **radius:** oleada 11 — Shared components — rounded-lg → rounded-md ([434e88e](https://github.com/Patricoaa/ERPGrafico/commit/434e88ea75d6911596cc558d4c1941acba9a9da5))
* **radius:** oleada 12 — Resto — rounded-lg → rounded-md ([8bbc0e8](https://github.com/Patricoaa/ERPGrafico/commit/8bbc0e8e1f2668cab1d7bfb3888418c64d2a40d6))
* **radius:** oleada 2 — Production — rounded-lg → rounded-md ([e020734](https://github.com/Patricoaa/ERPGrafico/commit/e0207343ee6fadae78afcb8df1b7565e0f9e9f91))
* **radius:** oleada 3 — Purchasing — rounded-lg → rounded-md ([792834a](https://github.com/Patricoaa/ERPGrafico/commit/792834a3106d726a563c4b390500b30cd91debe7))
* **radius:** oleada 4 — Sales — rounded-lg → rounded-md ([0379544](https://github.com/Patricoaa/ERPGrafico/commit/0379544b98e7ad89da93e4a416c7c62dafe2b645))
* **radius:** oleada 5 — Billing — rounded-lg → rounded-md ([2899ee6](https://github.com/Patricoaa/ERPGrafico/commit/2899ee6a8bb917360d13b1d508896a905fe5a6fe))
* **radius:** oleada 6 — Finance — rounded-lg → rounded-md ([79e0f9f](https://github.com/Patricoaa/ERPGrafico/commit/79e0f9faf23b5b6f4f92001129b3ce3903987dee))
* **radius:** oleada 7 — Workflow — rounded-lg → rounded-md ([7dc0740](https://github.com/Patricoaa/ERPGrafico/commit/7dc07404db2a58f07a5f86bbc39caf96de672fdc))
* **radius:** oleada 8 — Inventory — rounded-lg → rounded-md ([7461f09](https://github.com/Patricoaa/ERPGrafico/commit/7461f09166fa150c03fc1c437541e15a026462a1))
* **radius:** oleada 9 — Settings/Partners — rounded-lg → rounded-md ([c3718b2](https://github.com/Patricoaa/ERPGrafico/commit/c3718b247a187463033a828c872ea0ec72ed596e))
* reaplicar subTabs en PageSectionHeader (segunda línea) ([7ea90f4](https://github.com/Patricoaa/ERPGrafico/commit/7ea90f413e26bbfc99a8bced442043ae106a8f7b))
* redirigir al login con feedback cuando expira el token ([5096033](https://github.com/Patricoaa/ERPGrafico/commit/5096033ad9cf05a042e14b76110980946fb0f554))
* reduce useServerDate staleTime from 5min to 30s ([d8cce46](https://github.com/Patricoaa/ERPGrafico/commit/d8cce460536934cc38da4d47188963d5270a08dc))
* reducir CmykRing dot a 12px (h-3 w-3) con m-auto ([c467e32](https://github.com/Patricoaa/ERPGrafico/commit/c467e32a1369b7f1483d867f90999e1c4ab076fe))
* reducir dot CmykRing y Minus a 10px (h-2.5 w-2.5) ([8c03ba6](https://github.com/Patricoaa/ERPGrafico/commit/8c03ba617774ef751ceb71c2fc49b77d30b60432))
* reemplazar absolute+m-auto por flexbox centering para compatibilidad con Firefox ([e0985ee](https://github.com/Patricoaa/ERPGrafico/commit/e0985ee9004956aaa3151a6770d803978c76e85a))
* reemplazar flex por CSS Grid place-items-center para centrado cross-browser del CmykRing ([0d12c27](https://github.com/Patricoaa/ERPGrafico/commit/0d12c272f97d0ff8ce4be011a2323e283562e47a))
* remediar drift de zona horaria — parseDateOnly, useServerDate, usePeriodValidation, CELERY_TIMEZONE, utcnow ([ddcb197](https://github.com/Patricoaa/ERPGrafico/commit/ddcb1979b4a12caf85c67b81a10637792b250423))
* remove [@transaction](https://github.com/transaction).atomic from handle_task_update to prevent nested savepoint ([d700711](https://github.com/Patricoaa/ERPGrafico/commit/d700711012d91d31885b2d8f35b23d26e14c8bf3))
* remove avatar thumbnail from list view name column (not needed in table format) ([e351bcc](https://github.com/Patricoaa/ERPGrafico/commit/e351bcc71da1529b4489dd80a190dc29ec0df278))
* remove border inferior de PageSectionHeader ([4f67bc1](https://github.com/Patricoaa/ERPGrafico/commit/4f67bc192dbc40c87a4a5ce8ddf35e6883e2a292))
* remove broken server-side pre-fetch of sales orders ([ef4fd55](https://github.com/Patricoaa/ERPGrafico/commit/ef4fd55a37c9e738da8a621d3484ef5e57723c57))
* remove unused variables, configure ESLint underscore ignore, ignore eslint-rules ([dafba58](https://github.com/Patricoaa/ERPGrafico/commit/dafba58f6553c615b89cc1e4e39b2c81b1ffa9d4))
* remover padding horizontal duplicado en PageContainer anidado (causaba 64px vs 32px de PageSectionHeader) ([dbb0468](https://github.com/Patricoaa/ERPGrafico/commit/dbb0468e35a58669ed3a159303e9fa3c32df09bc))
* replace placeholder queryset in NoteWorkflowViewSet ([d30a7f3](https://github.com/Patricoaa/ERPGrafico/commit/d30a7f329e496986880b77bd7e8621bb65e8730c))
* reset FiscalYearClosingWizard toggle states on open ([1448be5](https://github.com/Patricoaa/ERPGrafico/commit/1448be54a35609350e5f3414ec8369e603870c72))
* reset GenericWizard currentStep when modal reopens ([2110e23](https://github.com/Patricoaa/ERPGrafico/commit/2110e2379ba81e4dd1b494f67cdaf653e81503ab))
* reset MobilizeEarningsWizard date and description on open ([4d974b2](https://github.com/Patricoaa/ERPGrafico/commit/4d974b2308b26aaf7d2f646bfda0cc2d722e9480))
* reset MovementWizard form state when modal reopens ([2129138](https://github.com/Patricoaa/ERPGrafico/commit/2129138e637eb1e7f117249d37f71ab7012a9ada))
* resolve 10 lint errors (pagination, hooks-order, cascading-render, any) ([c65812e](https://github.com/Patricoaa/ERPGrafico/commit/c65812e1ed168b4dd50c24dce7ed00385f36800e))
* resolve 17 TypeScript errors blocking type-check ([c0ebe2c](https://github.com/Patricoaa/ERPGrafico/commit/c0ebe2c25db479608477dac4664c7d32603e8850))
* resolve 30+ TypeScript type errors across 12 files ([1390c57](https://github.com/Patricoaa/ERPGrafico/commit/1390c57535c9efc4c81f8fd68a87f7139cf0b5ea))
* resolve ImportError by consolidating core/services.py into services/ package ([5e2794f](https://github.com/Patricoaa/ERPGrafico/commit/5e2794fec1fa3099910459e5747a556337f90ee0))
* resolve phase 3 validation bugs ([1c72668](https://github.com/Patricoaa/ERPGrafico/commit/1c726683a1971777348b5fccd6ef151e831e4532))
* resolve TS errors in touched files ([750a916](https://github.com/Patricoaa/ERPGrafico/commit/750a91610e1f0f389fefa17f0e3af0ce557181a8))
* resolve type errors from unknown data.id and outdated Sentry type ([29e5f24](https://github.com/Patricoaa/ERPGrafico/commit/29e5f2427a62b0b62c02fd6ec1bea0d6158df32f))
* restore EntityBadge visual in compra column, wrap with openHub button ([6859351](https://github.com/Patricoaa/ERPGrafico/commit/685935166684ac89ba4ebe4da35573abd8b9beaa))
* **rounded:** corregir jerarquía de radios en POS y componentes compartidos ([78c574d](https://github.com/Patricoaa/ERPGrafico/commit/78c574d62730de3c9d074bedde9ec128bbee93eb))
* **sales,pos:** SaleOrderSerializer lines returning PKs instead of objects, add pos_session filter ([bc2e215](https://github.com/Patricoaa/ERPGrafico/commit/bc2e215f0f62d4e900d0b7f67402e3ed684c3ce7))
* **sales:** add display_id to SaleOrder type to resolve TS error ([08018b7](https://github.com/Patricoaa/ERPGrafico/commit/08018b7107d24a98b698f67cef1d19523c1d1e6e))
* **sales:** revert pos_session filter — POS must show all orders regardless of session ([b30c6c9](https://github.com/Patricoaa/ERPGrafico/commit/b30c6c9a7effb2caae4aa7ae5877be300bb08673))
* **sales:** use manufacturing_profile instead of mfg_profile in prefetch_related ([4753707](https://github.com/Patricoaa/ERPGrafico/commit/4753707d71f5a54f3cc025f7c7a753264459692e))
* **search:** botón de búsqueda universal solo ícono ([f746c91](https://github.com/Patricoaa/ERPGrafico/commit/f746c91b633a0f9e15df60bd14287f67957338cf))
* **seed:** añadir card_number a tarjeta de crédito Visa Chile ([2e4b0ed](https://github.com/Patricoaa/ERPGrafico/commit/2e4b0ed37742d3c231efc912bf2908e5d648f7eb))
* **seed:** Fase 6 - actualizar setup_demo_data.py con nuevas cuentas IFRS ([f0c095c](https://github.com/Patricoaa/ERPGrafico/commit/f0c095cccf837fac0f4bf6f79af214a12c9be13f))
* **serializers:** eliminar imports cross-app top-level (audit 7.1) ([3dd6867](https://github.com/Patricoaa/ERPGrafico/commit/3dd68676cebabcecb14d96fcb4da9d8d4cca6b2c))
* **serializers:** eliminar ORM queries en serializers (audit 5.3) ([14fbd07](https://github.com/Patricoaa/ERPGrafico/commit/14fbd077557f64819770ed21ddcd5703c1724b07))
* **server-fetch:** bail out early if no access token to avoid 401s ([8b208f2](https://github.com/Patricoaa/ERPGrafico/commit/8b208f2866a4b3a99354cb8adce7299113980eed))
* set pagination_class=None on 22 master data viewsets, update contract and test ([d07c1bb](https://github.com/Patricoaa/ERPGrafico/commit/d07c1bb81de082ce1481a0647739e7c8fd850274))
* **settings:** add consumable_account to Compras tab, remove ghost field, standardize labels ([b4294eb](https://github.com/Patricoaa/ERPGrafico/commit/b4294ebcc10b22899e1736bfb8e2344bd0e395b6))
* **settings:** cerrar UI gap de tax_withholding_account ([5d80ebc](https://github.com/Patricoaa/ERPGrafico/commit/5d80ebc5d435d45c50c3f3d37ff15b68f8f62a31))
* **settings:** Fase 2 - corregir accountType inconsistente en frontend ([3b33566](https://github.com/Patricoaa/ERPGrafico/commit/3b3356631490491d9ed21e01cf6b4cc39fd691f4))
* **shared/DocumentAttachmentDropzone:** remove duplicate Upload icon inside dropzone area ([e64bb3b](https://github.com/Patricoaa/ERPGrafico/commit/e64bb3b7b6046948da723ce6579c2ee80e0b8790))
* **shared/DocumentAttachmentDropzone:** restore Upload icon inside dropzone, remove icon prop from LabeledContainer ([0d9656f](https://github.com/Patricoaa/ERPGrafico/commit/0d9656ff9a6b7561ed22b00543cb2854174a6292))
* **shared:** add hover:text-* to intentClasses to override ghost hover:text-accent-foreground ([1a77b44](https://github.com/Patricoaa/ERPGrafico/commit/1a77b44920145ab4d1a220ccb83ceab355d326f5))
* **shared:** hover-only bg on action buttons, smaller CmykRing dots, rounded-lg dock ([aeb12e3](https://github.com/Patricoaa/ERPGrafico/commit/aeb12e3b720fe7d9333e55548d951633ed1b3348))
* **smart-search:** resolve type errors with FieldDef union narrowing ([8ce0e13](https://github.com/Patricoaa/ERPGrafico/commit/8ce0e1338d7bf6e040a8f6c614c05133414654f9))
* **SmartSearchBar:** posicionar dropdown explícitamente debajo de la barra con top-full ([0a939fd](https://github.com/Patricoaa/ERPGrafico/commit/0a939fdc6b5f4aee677ca2b3974fe47ce498c70d))
* **smartsearch:** remove redundant hover:ring-2 causing double border ([396ea81](https://github.com/Patricoaa/ERPGrafico/commit/396ea81e42a2ff8a169525a5b566028d92dff6e3))
* SQLite compat — SearchVectorField/GinIndex fallback para tests locales ([9227378](https://github.com/Patricoaa/ERPGrafico/commit/92273786f066a9f4db684a460a9d05e760cea939))
* **status:** replace raw status rendering with StatusBadge or suppress ([647dddb](https://github.com/Patricoaa/ERPGrafico/commit/647dddba0d3d7dbd7b69afd809cdfe9921f92ee9))
* sync JWT token to non-httponly cookie on client side for SSR auth ([2080299](https://github.com/Patricoaa/ERPGrafico/commit/20802994c16ef1234eef722d7b40a5cf7caf87f6))
* **TabBar:** add flex flex-col to horizontal content wrapper for inner scroll ([535d53d](https://github.com/Patricoaa/ERPGrafico/commit/535d53d5759bbbf2312da896f42fdf662207dc78))
* **TabBar:** badge denso text-[7px] → text-[9px] para accesibilidad y cumplir contrato (§92) ([5a4ff61](https://github.com/Patricoaa/ERPGrafico/commit/5a4ff61d9f3343a050283bf1a335e000db4d77ce))
* **TabBar:** eliminar pt-3 extra en variant toolbar que lo hacía más alto que otros elementos ([00cbd4c](https://github.com/Patricoaa/ERPGrafico/commit/00cbd4c5684d76e1f5f71aaf1ce7e3ced4825b6e))
* **TabsSegment:** suppress "Todos" tab when defaultValue is set ([1d74c14](https://github.com/Patricoaa/ERPGrafico/commit/1d74c14f059cbb4993562998b10149379f8f94f1))
* **tarjetas:** rename compra column, add purchase_order_display_id badge, remove referencia column ([effce8e](https://github.com/Patricoaa/ERPGrafico/commit/effce8e13eacc12ac7358d12cb26e6e4e0a434a4))
* **terminal-devices:** remove status/is_active field and fix drawer spacing ([dae9631](https://github.com/Patricoaa/ERPGrafico/commit/dae963115c2080d69ff042991fc72b46cee2ed80))
* **toolbar:** adjust view selector container — rounded-sm, no border, h-9 ([472b701](https://github.com/Patricoaa/ERPGrafico/commit/472b701bda42bc4b2775427f6347c8aa2ade4bd5))
* **toolbar:** remove duplicate view toggle in Row 1, hide view selector when ≤1 view ([f417aff](https://github.com/Patricoaa/ERPGrafico/commit/f417aff9da604b858fc9e33fd288e42aaa8094f6))
* **toolbar:** remove redundant justify-between on Row 1, flex-1 now fills correctly ([48f8d3d](https://github.com/Patricoaa/ERPGrafico/commit/48f8d3de2d3da25a68f08b0b5b5d087ecee568ff))
* **toolbar:** SmartSearch rounded-md→rounded-sm, align all toolbar elements to atomic radius ([bd39c60](https://github.com/Patricoaa/ERPGrafico/commit/bd39c609f1a8d13ea29ba9536c42810f1096f658))
* **toolbar:** view selector container rounded-sm -> rounded-md ([4d86163](https://github.com/Patricoaa/ERPGrafico/commit/4d861635402590dd356bcbb41eaef80e5e121ab2))
* **tracking:** corregir tracking classes en 9 archivos + contrato ([06507c6](https://github.com/Patricoaa/ERPGrafico/commit/06507c62f5620e806e08954cad4f59ad0070da34))
* **transaction-drawer:** use Record<string, unknown> with explicit cast instead of any in DRAWER_MAP ([ba391e9](https://github.com/Patricoaa/ERPGrafico/commit/ba391e9d315e7f04c36b0f7ec0694b9a65c91e57))
* **treasury:** add display_id and partner_name search filters to backend + hook ([97b3cca](https://github.com/Patricoaa/ERPGrafico/commit/97b3cca08b2e39f8a7431587fc0b485e99cc65bf))
* **treasury:** add error states to LoanViewDrawer and BankStatementDrawer ([c92221c](https://github.com/Patricoaa/ERPGrafico/commit/c92221c62b3dcd4522278a72fda913e7b7b49860))
* **treasury:** add missing import for TreasuryMovementSelector in serializer ([39fe39a](https://github.com/Patricoaa/ERPGrafico/commit/39fe39af19fc9142a6352bd57497d5788efa8dc4))
* **treasury:** add missing lazy import for TreasuryMovementSelector in get_queryset ([1c5fea6](https://github.com/Patricoaa/ERPGrafico/commit/1c5fea6635186d65b0d9eddbcddd7cad1602cea9))
* **treasury:** border inferior de métricas solo visible con mini-KPIs ([f83ed7c](https://github.com/Patricoaa/ERPGrafico/commit/f83ed7cb5783fa815db487b24d49b494cef52935))
* **treasury:** corregir UserDrawer con fetch completo de datos al abrir desde columna usuario ([05d1f49](https://github.com/Patricoaa/ERPGrafico/commit/05d1f496b58058788fc7193b99f134003289830f))
* **treasury:** eliminar waterfall de skeletons en unbilled charges ([134ad24](https://github.com/Patricoaa/ERPGrafico/commit/134ad241d1e46f590904fc7e59de23624cd0d30b))
* **treasury:** hover solo sobre Deuda con React state + renombrar + Líneas a Línea de Crédito ([57c07d6](https://github.com/Patricoaa/ERPGrafico/commit/57c07d63bd7437a176e68ea774e55a0f4de9cbef))
* **treasury:** inline get_document_info to remove last TreasuryMovementSelector dependency in serializer ([beafb6b](https://github.com/Patricoaa/ERPGrafico/commit/beafb6b82cf6950c394aa72adc5547e2096a5b99))
* **treasury:** inline get_partner_name/get_partner_id logic to avoid selector import issue ([c5d0e70](https://github.com/Patricoaa/ERPGrafico/commit/c5d0e7002eae182886a03433647f483c3f1dca98))
* **treasury:** justify-between layout, remove truncation from card ([5969a04](https://github.com/Patricoaa/ERPGrafico/commit/5969a04cd37877f7ae96c6821e1b725e837ec339))
* **treasury:** match disponible dropdown style with segmentation bar ([21e0cde](https://github.com/Patricoaa/ERPGrafico/commit/21e0cdec6b764abab6ed9c8ab153586491af02ca))
* **treasury:** Metric siempre visible + seed demo data activa para overview ([20828a2](https://github.com/Patricoaa/ERPGrafico/commit/20828a220900b4bc5352d2c06c1a1643b11d5373))
* **treasury:** mini-KPIs sin card wrapper, tipografía igual a primera línea ([bd972cf](https://github.com/Patricoaa/ERPGrafico/commit/bd972cff1d969b67b59341786a161749fb76e5bc))
* **treasury:** mini-KPIs visibles solo al hover sobre Deuda + colores warning ([ad2512c](https://github.com/Patricoaa/ERPGrafico/commit/ad2512c62b658e544770bf3589acb8c025678687))
* **treasury:** mover import de IsAuthenticated a nivel de módulo ([e822430](https://github.com/Patricoaa/ERPGrafico/commit/e8224304eee1ce172ad9430bfe9a44fa9375a0e8))
* **treasury:** ocultar borde inferior y padding de métricos/mini-KPIs sin hover ([3b8d580](https://github.com/Patricoaa/ERPGrafico/commit/3b8d5804145c3669f5c9878aa2c88da0744792f6))
* **treasury:** prevent 500 error on unauthenticated pos-sessions/current request ([0653521](https://github.com/Patricoaa/ERPGrafico/commit/06535211c8bc92c26dd14bd08c0c39f4ba1855bd))
* **treasury:** quitar recuadro warning de mini-KPIs, solo texto plano ([f643bef](https://github.com/Patricoaa/ERPGrafico/commit/f643befd7db1185442795939546740159356cd43))
* **treasury:** remove redundant partner_name search, add amount range segment ([0eeacf8](https://github.com/Patricoaa/ERPGrafico/commit/0eeacf8aa1aefbdbd2e83a08a6bdb366c832f8d9))
* **treasury:** remove redundant SkeletonShell wrappers causing visual noise during load ([d05fdc4](https://github.com/Patricoaa/ERPGrafico/commit/d05fdc4a072b90683ddccc2e4429a218b25442e4))
* **treasury:** remover columna usuario de tabla de movimientos ([2b47085](https://github.com/Patricoaa/ERPGrafico/commit/2b47085cf7abd228687ce0b0f540b49575c3a0a2))
* **treasury:** replace Drawer with BaseModal in SaleSelection ([5e1c6e4](https://github.com/Patricoaa/ERPGrafico/commit/5e1c6e442e017f1bae9443ea7082d985d8b41fb4))
* **treasury:** restore accidentally deleted serializers from previous refactor ([c9ba564](https://github.com/Patricoaa/ERPGrafico/commit/c9ba5645cfcd2a67fe94d6661fd01d8049d05d21))
* **treasury:** set card as default view in module-registry ([a0cdcd5](https://github.com/Patricoaa/ERPGrafico/commit/a0cdcd5a72bb49ef3db445b175b9e60b5ea1179e))
* **ui:** ajustar drawer de configuración a lado derecho con gap y reubicar SmartSearchBar en toolbar ([be4658e](https://github.com/Patricoaa/ERPGrafico/commit/be4658e65c44a94f4bc15c9e6745e55fedc2c758))
* **ui:** aumentar contraste icon container vs card bg usando bg-accent ([cdd35fc](https://github.com/Patricoaa/ERPGrafico/commit/cdd35fca722a8758d1221d2c19f65a094a65de99))
* **ui:** botón calculadora en focus mientras drawer está abierto ([3694d13](https://github.com/Patricoaa/ERPGrafico/commit/3694d138c7afd786e0d9847d2246aeafa0d892ac))
* **ui:** cambiar 'Salir' por 'Cerrar Sesión' y unificar borde/redondeado del avatar del POS con el layout principal ([1ad1d69](https://github.com/Patricoaa/ERPGrafico/commit/1ad1d695b0b9785fe7c68779f02665bb00b9b701))
* **ui:** fix drawer right gap by using correct tailwind v4 important syntax ([1812b36](https://github.com/Patricoaa/ERPGrafico/commit/1812b36a86c8ce1f45ddb0c8ebac1f4074e5a4fa))
* **ui:** improve Alert text contrast for accessibility ([53377f9](https://github.com/Patricoaa/ERPGrafico/commit/53377f9f77a4207a87db822481a0651cc368582c))
* **ui:** inicializar container del drawer síncronamente para portal correcto ([0b205c3](https://github.com/Patricoaa/ERPGrafico/commit/0b205c37ce2f9e152f70c6bbdd243d15758a79d3))
* **ui:** make card-accent-cmyk use vertical gradient (180deg) and 4px width ([0ec64e4](https://github.com/Patricoaa/ERPGrafico/commit/0ec64e4ba90d176b593c0647c06a5cb83612d4e4))
* **ui:** mejorar contraste de contenedores de iconos en EntityCard y DomainCard ([c0258ee](https://github.com/Patricoaa/ERPGrafico/commit/c0258ee593a556f8134f8fb1b1c07a85b1eb604a))
* **ui:** ModuleLauncher — reemplazar dot por accent-visible persistente ([14f7e5c](https://github.com/Patricoaa/ERPGrafico/commit/14f7e5c9b9c0d920cba9cb785f7bdea0ff745367))
* **ui:** persistir accent cmyk en PhaseCard cuando acordeón está abierto ([e5b844f](https://github.com/Patricoaa/ERPGrafico/commit/e5b844fc4dc0f0adfcb9acd590acef365717d7b8))
* **ui:** persistir accent cmyk y arrow cuando hub panel está abierto ([532a931](https://github.com/Patricoaa/ERPGrafico/commit/532a93140129b5ecc5258019749251cef8907c2b))
* **ui:** prevent pagination overflow and restore card view scrollbar ([6d7e384](https://github.com/Patricoaa/ERPGrafico/commit/6d7e3844a00a0a6aed0267a3b8f995050ce371b5))
* **ui:** quitar bg-accent del selected state y mostrar arrow en focus ([554de5d](https://github.com/Patricoaa/ERPGrafico/commit/554de5df565b19b527a48ffe27186ab77490beb6))
* **ui:** re-agregar leftAction en render path embedded de DataTable ([201135d](https://github.com/Patricoaa/ERPGrafico/commit/201135dcfe0df6edfe86c0cec50e22e763b770d7))
* **ui:** redondear esquinas exteriores del drawer derecho embebido ([848e305](https://github.com/Patricoaa/ERPGrafico/commit/848e30518f784b8373289e5d5fd457d4ac4aa9a3))
* **ui:** reducir tamaños clamp y añadir mas columnas en ModuleLauncher ([4bf412f](https://github.com/Patricoaa/ERPGrafico/commit/4bf412f0e9d3190b5e0dc4f7c72fc278215761e9))
* **ui:** reestructurar card-accent-cmyk con opacity para que .accent-visible funcione ([81b5494](https://github.com/Patricoaa/ERPGrafico/commit/81b5494a3a9357ec898ac994c28d45f67ed7622b))
* **ui:** remove orphan icons from LabeledContainer wrappers ([3d64678](https://github.com/Patricoaa/ERPGrafico/commit/3d64678348cf1e1924478b10a909d1c216b095bb))
* **ui:** remove unnecessary rounded container from PurchaseOrderSummaryCard and soften RadioCard description ([f9dedf7](https://github.com/Patricoaa/ERPGrafico/commit/f9dedf7206986765f372e8606b4b5ca01030adf0))
* **ui:** remover border del drawer derecho para alinear con borde del main ([be2c79b](https://github.com/Patricoaa/ERPGrafico/commit/be2c79b40fe3d3480c0d9c306bf4d915802a3f4d))
* **ui:** restructure TabBar underline with proper focus-visible indicator ([fb73541](https://github.com/Patricoaa/ERPGrafico/commit/fb735411af6848a717bd077d4845f3736431fa5b))
* **ui:** tooltips en botones ghost y stats a la izquierda de ajustes ([213710d](https://github.com/Patricoaa/ERPGrafico/commit/213710d8ceb80fe392f18a8f6c6a44bea8cdd084))
* **ui:** use side=bottom for full screen wizard drawers ([a43ba18](https://github.com/Patricoaa/ERPGrafico/commit/a43ba1871ea4c2088e3ef95fa2a079013092833c))
* unificar prefijos de transacciones y documentos ([3c76c12](https://github.com/Patricoaa/ERPGrafico/commit/3c76c1264c89a1b4841534b3af7727c396f05a4b))
* unwrap paginated DRF responses in product search and BOM/invoice selectors ([e024ab2](https://github.com/Patricoaa/ERPGrafico/commit/e024ab2f83d99246b50982a4d2f1bfbddbf77a94))
* update cross-feature imports to use barrels (invariant [#3](https://github.com/Patricoaa/ERPGrafico/issues/3)) ([257ca77](https://github.com/Patricoaa/ERPGrafico/commit/257ca776f223c663e829f8996ce4904901571026))
* update remaining page clients and SegmentationBar import ([8cb76cb](https://github.com/Patricoaa/ERPGrafico/commit/8cb76cbd73149e612f7f1037fcc77b1922c621f9))
* usar peer-data- en vez de group-has- para evitar filtrado entre RadioCards ([ba78519](https://github.com/Patricoaa/ERPGrafico/commit/ba785194ca0ae4e0ee4b03e912205e053a1186c3))
* usar sintaxis Tailwind v4 group-has-data- en RadioCard ([1b629d0](https://github.com/Patricoaa/ERPGrafico/commit/1b629d063db89a7d83f6508ac411a74b21c07e14))
* use integer step=1 and placeholder=0 for all CLP currency inputs ([2c1f884](https://github.com/Patricoaa/ERPGrafico/commit/2c1f88447d1573867fe5892d12de85cf0520301c))
* use underline variant for TabBar in all drawers ([a90b5fe](https://github.com/Patricoaa/ERPGrafico/commit/a90b5fe2c1eb497f0c3754afb6bc2cd7b9299a12))


### ✨ Features

* **accounting:** add card view with EntityCard to journal entries list ([646204c](https://github.com/Patricoaa/ERPGrafico/commit/646204ca77e3e3eb34a5d9560bbb663617e24243))
* **accounting:** add GlosaBuilder and glosa conventions doc ([54e9955](https://github.com/Patricoaa/ERPGrafico/commit/54e99556666531869f96533e42c6a6a2cff5d75a))
* **accounting:** agregar modal de estado de resultados al wizard de cierre ([d18c1bc](https://github.com/Patricoaa/ERPGrafico/commit/d18c1bcb59e1196bdf46ffb998aaf3ead50bae00))
* **accounting:** agregar segmentación a cierres contables ([5fdd834](https://github.com/Patricoaa/ERPGrafico/commit/5fdd834d7a3c6dce2dcb314a9416c2ea48fa5485))
* **accounting:** automatizar apertura y clasificacion de utilidades ([c9e2a5d](https://github.com/Patricoaa/ERPGrafico/commit/c9e2a5d7ad3463c9988c608361537ab84122448a))
* **accounting:** Fase 1 - nuevas cuentas IFRS y corrección de mapeos ([31c8b5f](https://github.com/Patricoaa/ERPGrafico/commit/31c8b5f8d0c838cd58e2aa81723b528998c4c1bd))
* **accounting:** migrar cuentas contables de RRHH a AccountingSettings ([b957528](https://github.com/Patricoaa/ERPGrafico/commit/b9575289584bbfac5e67d08b4f9a4f2433b7f95c))
* **accounting:** migrate all journal entry descriptions and labels to GlosaBuilder ([89f2cee](https://github.com/Patricoaa/ERPGrafico/commit/89f2ceec500164a3e579fb6dc786217442bef3a0))
* **accounting:** remove manual 'Generar Asiento Apertura' button (automated) ([cf6b302](https://github.com/Patricoaa/ERPGrafico/commit/cf6b3020d63de1d0321e382d01fa61a70da3ce1b))
* **accounting:** snapshot account→report category mappings at fiscal year close ([be29ba0](https://github.com/Patricoaa/ERPGrafico/commit/be29ba0e80609ae6befb809f54886ab0a614ad7b))
* **accounting:** transformar wizard de cierre a drawer embebido ([717be1d](https://github.com/Patricoaa/ERPGrafico/commit/717be1d9b5fdc44c981414714879f46f6844dfe6))
* **accounts:** páginas de cuentas contables por módulo con UnderlineTabs ([7011e32](https://github.com/Patricoaa/ERPGrafico/commit/7011e32ab687407682d36655c4c415beceee7721))
* **accounts:** unificar vistas de cuentas contables en pagina unica ([046b2b2](https://github.com/Patricoaa/ERPGrafico/commit/046b2b27ddd2c9bd74e9931a89f339c274497aa6))
* Add [@idempotent](https://github.com/idempotent)_endpoint to critical backend views ([0a7ab44](https://github.com/Patricoaa/ERPGrafico/commit/0a7ab445139248bfc13b292ae98b0044ea01251a))
* add cardGroupBy with date grouping across entity views, fix treasury search, add credit segmentation ([1196690](https://github.com/Patricoaa/ERPGrafico/commit/1196690cd0c41cb938c871697883887d74bad0fc))
* add conditional skeleton to EntityCard via cardSkeleton prop ([0575a72](https://github.com/Patricoaa/ERPGrafico/commit/0575a72dec637286dff7366a7575109ebab6f541))
* add date-grouped card view (cardGroupBy) + activate for treasury movements ([375f5c6](https://github.com/Patricoaa/ERPGrafico/commit/375f5c60b007c92c35c1264b95f337a2c56e0240))
* add initialSorting prop + force sort for cardGroupBy; remove sticky/border, reduce font in group headers ([92f213e](https://github.com/Patricoaa/ERPGrafico/commit/92f213e594c77e40ca0d71304646570d862e0bdc))
* add real granularity control and date-range filtering to card statement analytics ([c6b5fe0](https://github.com/Patricoaa/ERPGrafico/commit/c6b5fe01443614f8ee34e0d33349fada1b2ae766))
* add status field to TreasuryMovement, refactor delete_* to cancel_* services ([82a33c6](https://github.com/Patricoaa/ERPGrafico/commit/82a33c6f28afcc03f66acafdb72a475e2382292c))
* add visible borders to task cards and HUB phase cards ([e4de30d](https://github.com/Patricoaa/ERPGrafico/commit/e4de30da1858235402943f162904aa3bb109fbf4))
* agregar avatar + contenedor rounded-xl bg-muted al dropdown de usuario ([53f18fb](https://github.com/Patricoaa/ERPGrafico/commit/53f18fb89f0c77f8b0b4deee06f5c5acd5443e60))
* Agregar DEBIT_CARD como método de pago visible en selector de tesorería ([21f720a](https://github.com/Patricoaa/ERPGrafico/commit/21f720ae9d73f6ed8e33ada6a0c92cdb98524be6))
* agregar emptyState compartido a tabla de reconciliación bancaria ([e421970](https://github.com/Patricoaa/ERPGrafico/commit/e421970da87b2eb8132339a011670671b06abe48))
* agregar PageSectionHeader como elemento superior en todas las páginas de módulos ([20a337a](https://github.com/Patricoaa/ERPGrafico/commit/20a337a4394747d130ba8e19582b10d699516233))
* agregar variant circle al Checkbox con CmykRing y aplicar en todas las DataTables ([8bc46a9](https://github.com/Patricoaa/ERPGrafico/commit/8bc46a959fc8e2dae6f7c63b2d03bbb7b5b54b9f))
* Añadir selector de cuenta de tesorería al anular pago y conectar register-payment-return ([a8dfc21](https://github.com/Patricoaa/ERPGrafico/commit/a8dfc216ec733bd42fc15347e0cb4189039c79fe))
* **analytics:** donut with % labels and 3-category breakdown (Cuotas + Otros Cargos + Intereses/Comisiones) ([24c6aca](https://github.com/Patricoaa/ERPGrafico/commit/24c6aca03f8260087a6e16481e4041a9d267f755))
* **analytics:** line-chart for order volume, treasury-aligned payment methods, axis legend spacing ([97a3bb5](https://github.com/Patricoaa/ERPGrafico/commit/97a3bb5aaa93a5fcd67638e647908abb980d466a))
* **archivo:** estandarizar is_active en patrón Archivo (deuda deletion-policy) ([515423e](https://github.com/Patricoaa/ERPGrafico/commit/515423e74a742af0f9830eebf66cef6a7b9ef73d))
* **archivo:** fase 2 — retirar alias `active` de la API de Product/UoM ([3ad4742](https://github.com/Patricoaa/ERPGrafico/commit/3ad474241a5febdc5a8089e9bc3dcf90f344b1b7))
* **barrels:** crear barrels faltantes (audit, notifications, 20 api/ barrels) ([a4cbcd4](https://github.com/Patricoaa/ERPGrafico/commit/a4cbcd492926938795590df628f7a0a5fd9b631d))
* **billing,finance,pos:** migrate to segmentation model ([d40fd63](https://github.com/Patricoaa/ERPGrafico/commit/d40fd630d48978c564202c751637c94cb1a57006))
* cerrar gap ESLint invariante [#5](https://github.com/Patricoaa/ERPGrafico/issues/5) — cubrir subdirectorios de feature ([de50d27](https://github.com/Patricoaa/ERPGrafico/commit/de50d273ca5bbb0100027f0b3295b3bcb79014bd))
* **charts:** migrate BankCenterDashboard to PieChart wrapper ([ddb48d5](https://github.com/Patricoaa/ERPGrafico/commit/ddb48d5f39032b90409d94955bba91892abaaf5c))
* close remaining section-10 contract gaps (10.4, 10.6, 10.7, 10.8, 10.10) ([500ad4e](https://github.com/Patricoaa/ERPGrafico/commit/500ad4e86d37771d108a43ff9020d6989f017677))
* **CmykRing:** SVG con círculos concéntricos en C/M/Y/K ([ca182f6](https://github.com/Patricoaa/ERPGrafico/commit/ca182f6c60db94996223e8ad9d5433dae05f8cf8))
* **compras:** mejorar segmentación con tabs de período, dropdowns HUB, fecha entrega y smartsearch ([a4b5cee](https://github.com/Patricoaa/ERPGrafico/commit/a4b5ceef4dd315beeac08d35f7ac8cb86694a19a))
* **compras:** smartsearch atómico + rango de montos en segmentación ([3ed4273](https://github.com/Patricoaa/ERPGrafico/commit/3ed427324658bf4cd6e8cafde2f781ba61fd308d))
* **contacts,hr:** migrate Contacts and Employees to createEntityActions ([14a75be](https://github.com/Patricoaa/ERPGrafico/commit/14a75be27dc7c6c7c528e2f63dc610fa896b40d6))
* **contacts:** migrate contact type to identity-enum ([b1315a4](https://github.com/Patricoaa/ERPGrafico/commit/b1315a4a37e664f1bd4f948d75e68fd4ea055474))
* **contacts:** roles automáticos, segmentación por rol y RUTs demo corregidos ([f868031](https://github.com/Patricoaa/ERPGrafico/commit/f868031b54800c56b80f0ca75b70d68967bce9ca))
* **core:** add delivery date to card footer and double-height product lines ([ffdc4a5](https://github.com/Patricoaa/ERPGrafico/commit/ffdc4a5ee8924609fc92e7d4741ece55c56244eb))
* **core:** add EntityPrefix enum and /api/core/entity-prefixes/ endpoint ([70887c2](https://github.com/Patricoaa/ERPGrafico/commit/70887c2d9afce6563b6ad98bdb5df71175b66688))
* **core:** implement background jobs infrastructure for async exports/imports ([d8ad568](https://github.com/Patricoaa/ERPGrafico/commit/d8ad568a0e4fb147d642f66f3baed1da710d76db))
* **dashboard:** add error.tsx per module to isolate crash blast radius ([b93291e](https://github.com/Patricoaa/ERPGrafico/commit/b93291e280645303f5a7b97ad2c3708468772ab7))
* DataTable toolbar drifts — toolbarActions typed array, SmartSearchBar prefix, cardGroupBy audit ([18afac4](https://github.com/Patricoaa/ERPGrafico/commit/18afac43456dee0217d139f540e5a99d0f529cbb))
* **design:** post-migration cleanup — P1-P8 ([fb9d9f2](https://github.com/Patricoaa/ERPGrafico/commit/fb9d9f201b97de724b9212b6d15942ee04f1ed7f)), closes [#15](https://github.com/Patricoaa/ERPGrafico/issues/15)
* **entity-card:** add showHeader/showBody/showFooter to Skeleton ([73104cd](https://github.com/Patricoaa/ERPGrafico/commit/73104cd70d2ffa526447ff478fdafd705eac1456))
* **entity-registry:** add feminine + description fields, auto-read in useDrawerIdentity ([7f9f490](https://github.com/Patricoaa/ERPGrafico/commit/7f9f490076ebfb435ab177ce5e371eaef3a5281a))
* Expand [@idempotent](https://github.com/idempotent)_endpoint to state transitions and secondary bulk operations ([8f5f45b](https://github.com/Patricoaa/ERPGrafico/commit/8f5f45baf38a404d23efe83e2f63b109c8cad641))
* **finance,accounting:** ocultar toolbar y graficos en modalidades compactas ([fbf5314](https://github.com/Patricoaa/ERPGrafico/commit/fbf5314bdf720eb230d6d90014317a69bf74a336))
* **finance:** add error states to all views ([4e930d6](https://github.com/Patricoaa/ERPGrafico/commit/4e930d6f4e14a259c1fb84cca7c5bf2b4c647d77))
* **finance:** improve Balance General with DistributionBar, sticky tables, dynamic period header ([9096f7c](https://github.com/Patricoaa/ERPGrafico/commit/9096f7caf21f03da5f8a1295e1a20d839342713a))
* **finance:** improve SkeletonShell usage in BudgetEditor, BudgetDetailView, StatementsView ([7c82f53](https://github.com/Patricoaa/ERPGrafico/commit/7c82f53f32bd91e108d371df2080f78709bd4ad0))
* **finance:** migrate manual fetch views to TanStack Query hooks ([4c6499a](https://github.com/Patricoaa/ERPGrafico/commit/4c6499a39ee8aa3bf8175e2f927bfade1ebcf367))
* **FormTabs:** estilo minimalista underline — fondo transparente, bold en inactive, active font-bold ([816d03b](https://github.com/Patricoaa/ERPGrafico/commit/816d03ba29cd92e54a7645ae544d5bd346e507bc))
* frontend HUB actions for cancel (PR 2) ([cf7d621](https://github.com/Patricoaa/ERPGrafico/commit/cf7d621668ea524a5364c99e14e1216f8c64d1b2))
* **hr,users:** migrate to segmentation model ([59445e0](https://github.com/Patricoaa/ERPGrafico/commit/59445e0e1dbe89db5d9c7cf6255d26eaeaf22aa8))
* **hr:** completar smart search en vistas de anticipos e inasistencias ([634189e](https://github.com/Patricoaa/ERPGrafico/commit/634189e03140aa19008aebd25d4cc228432b7afe))
* **hr:** make AFP (Institución Previsional) required in employee drawer ([2d11063](https://github.com/Patricoaa/ERPGrafico/commit/2d11063a6cff38543c66d64d2ce1a206e1812917))
* **hr:** migrate Absences and SalaryAdvances to createEntityActions ([e705cd7](https://github.com/Patricoaa/ERPGrafico/commit/e705cd7ab748f649206a1e00556a81758bbb1c79))
* **hub:** block annul button when period is closed via cancel_impact ([18d3fbe](https://github.com/Patricoaa/ERPGrafico/commit/18d3fbeb78d2a9ff2262c1bd80ca3f5d648845f6))
* image pipeline — WEBP output, content-based MIME validation, tighten client-side accept ([536b017](https://github.com/Patricoaa/ERPGrafico/commit/536b017cbf87e2cbc7897f050720e33d43ea20c7))
* implement CreditLine model, API, frontend + cleanup dead code ([6c4c7c3](https://github.com/Patricoaa/ERPGrafico/commit/6c4c7c3bb68740e7421ae48f007d120bbcda93d3))
* improve ModuleLauncher with portal, larger cards, and increased gap ([9bbe375](https://github.com/Patricoaa/ERPGrafico/commit/9bbe3750ced354e859372e47a881b0fa49eb5d06))
* **inventory,treasury,production,purchasing,accounting:** migrate to segmentation model ([2c77328](https://github.com/Patricoaa/ERPGrafico/commit/2c773284ef4279a717449be6287af1437e1e8331))
* **inventory+pos:** entity bus para catálogo POS con invalidación en tiempo real ([2d17022](https://github.com/Patricoaa/ERPGrafico/commit/2d17022172c868cc789b70c9e071c49557ed1425))
* **inventory:** migrate Category actions to createEntityActions shared pattern ([f433075](https://github.com/Patricoaa/ERPGrafico/commit/f4330750f70fbc5b87a904c60099421ae3b35933))
* **inventory:** migrate Products to createEntityActions ([fdd2008](https://github.com/Patricoaa/ERPGrafico/commit/fdd20080b1880739751f630b765d9f2b24b2f80c))
* **inventory:** migrate Subscriptions, Stock Moves, Warehouse to createEntityActions ([8833fab](https://github.com/Patricoaa/ERPGrafico/commit/8833fabb776834581b7ff0d98a47d75a02701728))
* **inventory:** migrate UoM Categories, UoM, and Pricing Rules to createEntityActions ([52cc7c7](https://github.com/Patricoaa/ERPGrafico/commit/52cc7c7e362596f762495a7a0c6124d793f08248))
* inyecta pagination_class explícitamente en list viewsets (Hallazgo 4) y agrega test de contrato ([661a676](https://github.com/Patricoaa/ERPGrafico/commit/661a6766662940f7f5ba94770e63b619ca2cb348))
* **layout:** eliminar MiniSidebar, main content ocupa todo el ancho ([1962b39](https://github.com/Patricoaa/ERPGrafico/commit/1962b395bbd3b1863b3a5a37103c257cf1c7abcd))
* **lint:** agregar ESLint rule mutation/must-mark-local + actualizar audit doc ([183e594](https://github.com/Patricoaa/ERPGrafico/commit/183e594e39740aa79f38bfe3cfa9254d3efd5976))
* migrar Step1_Items, ProductVariantsTab y PosTerminalDrawer a Checkbox variant circle ([102f848](https://github.com/Patricoaa/ERPGrafico/commit/102f8483763aa8690e618afaa694cbd262d490ad))
* migrate 5 entity views to DataTableView + update entity-registry ([0ed8888](https://github.com/Patricoaa/ERPGrafico/commit/0ed8888225d4c4185be9034a8f7ea13c755652f6))
* migrate Category B batch 1 - treasury movements, statements, budgets, payroll, users, partner transactions ([687244a](https://github.com/Patricoaa/ERPGrafico/commit/687244a72edb2175d4db1d74bffc093ab6b320e3))
* migrate pagination across all modules and enable global defaults ([f310dbe](https://github.com/Patricoaa/ERPGrafico/commit/f310dbebeb5099c4c3a75e7c455db3d38c4e09ef))
* migrate product_type if/elif chains to ProductTypeStrategy — ADR-0016 D-03 ([c781a20](https://github.com/Patricoaa/ERPGrafico/commit/c781a2057a72955f0f78bfc01303aefeae4a9037))
* **nav:** convertir nombre de módulo en selector dropdown con todos los módulos ([31fdbf6](https://github.com/Patricoaa/ERPGrafico/commit/31fdbf6ed11949c6d91adcdf21d3eabe6149691c))
* **nav:** dropdowns exclusivos — solo uno abierto a la vez ([0aa3ecc](https://github.com/Patricoaa/ERPGrafico/commit/0aa3eccdcf7113257f63b3997752b3690e3528fc))
* **nav:** dropdowns multinivel con promoción por permisos en HeaderNavDropdowns ([a29c91f](https://github.com/Patricoaa/ERPGrafico/commit/a29c91fcfb9cc72d1f025149973d34f14767dda5))
* **nav:** reemplazar module-launcher del navheader por hamburguesa siempre visible en el shell ([b7bdba1](https://github.com/Patricoaa/ERPGrafico/commit/b7bdba101ff4146e4eaa1d186cae40e78a2764f7))
* **notes/logistics:** move partial qty description to tooltip, expand table to fill container ([cf1bca2](https://github.com/Patricoaa/ERPGrafico/commit/cf1bca2657138cf96dcdc9c3c989c0646f1ea88d))
* **notes:** apply user feedback to wizard steps ([911481a](https://github.com/Patricoaa/ERPGrafico/commit/911481a1e36162544d87ffd809b432ff3955f020))
* **notes:** Phase 1 — canonical types + useNoteWizardState hook ([21c379e](https://github.com/Patricoaa/ERPGrafico/commit/21c379e403c3d3091c2135ed861fb4d0c2224e8b))
* **notes:** Phase 2 — shared step components ([614f49c](https://github.com/Patricoaa/ERPGrafico/commit/614f49c100b8474f32736da18d30cf4dfd3858ab))
* **notes:** Phase 3 — UnifiedNoteWizard orchestrator ([22bfd61](https://github.com/Patricoaa/ERPGrafico/commit/22bfd61e1b10880aef70ffdf66ec21a530a595b2))
* **notes:** Phase 4 — migrate callsites to UnifiedNoteWizard ([e39bc55](https://github.com/Patricoaa/ERPGrafico/commit/e39bc552c22954811a0f3cb1ede8f7d19a0ffbe9))
* **numpad:** mejorar componente con quickAmounts, label/displayValue y touch targets mayores ([f5c3226](https://github.com/Patricoaa/ERPGrafico/commit/f5c3226b0a229723290f9cfaec626aabc5955b46))
* **orders:** refactor PhaseCard actions to display at bottom as full-width ghost buttons ([de5e150](https://github.com/Patricoaa/ERPGrafico/commit/de5e150f195be7d4b577cc8da37bb36cd40daf91))
* **PaymentMethodSelector:** crédito asignado no-interactivo + bordes consistentes con logística ([82b26a4](https://github.com/Patricoaa/ERPGrafico/commit/82b26a4cf338952c9d94fa85d2c3a8a9f91de4b3))
* **PaymentMethodSelector:** rediseño con estética de tarjeta bancaria ([9c88aa4](https://github.com/Patricoaa/ERPGrafico/commit/9c88aa4a5f753c293a2ea8d27aa67910beadd321))
* persist view mode preference per user with ?view= priority ([58b76cd](https://github.com/Patricoaa/ERPGrafico/commit/58b76cdb818d0ef8b017d4e84c7a5841a2f043dd))
* **phase-0:** add foundational abstractions for DRY compliance ([3e0e3c2](https://github.com/Patricoaa/ERPGrafico/commit/3e0e3c2102fa7b1f5710c1a61379901f23163771))
* **pos:** 3-column layout with detail panel + fix NC/ND/payment modals not rendering in POS ([d185868](https://github.com/Patricoaa/ERPGrafico/commit/d185868370f90e4432a990ec8e730761d9647406))
* **pos:** añadir IsPOSSessionActive permission class para seguridad centralizada ([24fe6ae](https://github.com/Patricoaa/ERPGrafico/commit/24fe6ae6276ed756783a8f84853e6418582a57c1))
* **pos:** avatar menu, touch mode switch, retiro de socio en cart, ajustes visuales ([07ffae0](https://github.com/Patricoaa/ERPGrafico/commit/07ffae09513d396d5d00eea0035e5dcf4f37acd9))
* **pos:** embedded HUB panel inside SalesOrdersDrawer with split layout ([37e180b](https://github.com/Patricoaa/ERPGrafico/commit/37e180b3b12b60eaef96b76ee1a50e1c900958cb))
* **pos:** mover resumen de pago al panel derecho y limpiar centro ([2b4e527](https://github.com/Patricoaa/ERPGrafico/commit/2b4e52707536a5a43ea1a9ec02f59f0d89fe3236))
* **POS:** multi-pago con grid unificada y UX touch-friendly ([8fba5a1](https://github.com/Patricoaa/ERPGrafico/commit/8fba5a1273da19bf9cc1944ac0a09ac82e3dcb83))
* **pos:** POS Redesign, Layout Consistency and Checkout Wizard fixes ([857032e](https://github.com/Patricoaa/ERPGrafico/commit/857032ed1f100dd2541f5c691185bfd932f0ec3b))
* **pos:** rediseño CartItem con grid, stepper, UoM dialog y descuento en columna totales ([857ac8b](https://github.com/Patricoaa/ERPGrafico/commit/857ac8b9f0c05bd87f2da03c5cc793b13f552810))
* **pos:** rediseño CartItem con layout 3-columnas, long-press en steppers y targets táctiles 44px ([55b4ce4](https://github.com/Patricoaa/ERPGrafico/commit/55b4ce4f6cd880b41cecf8ad1ada9f3ebbffd82e))
* **pos:** unificar tamaños de fuente en CartItem, reducir touch targets a 36px, ajustar layout 7/5 ([b52d0ec](https://github.com/Patricoaa/ERPGrafico/commit/b52d0ec89db2782968dcf7b7b1c4ce6cbe62184b))
* **PR A:** integridad de cascada y compliance fiscal en cancel/annul ([c475ff0](https://github.com/Patricoaa/ERPGrafico/commit/c475ff04b5daeafddda31db6a444a7291cd7e96c))
* **PR B:** audit trail, motivo, semántica treasury y guards en cancel/annul ([e338e14](https://github.com/Patricoaa/ERPGrafico/commit/e338e1483c7ec36e90e65b62ffee68ef126d567f))
* **PR C:** HUB — modal unificado de anulación, motivo obligatorio y RBAC propio ([4485088](https://github.com/Patricoaa/ERPGrafico/commit/44850889365d7ffccc187c4483dff5e3ea9901bf))
* **PR D:** calidad, tests y sincronización documental cancel/annul ([91e1a8a](https://github.com/Patricoaa/ERPGrafico/commit/91e1a8ad4116f630083b933d4566091b876f7cbd))
* **products:** improve product list segmentation ([04c2d88](https://github.com/Patricoaa/ERPGrafico/commit/04c2d88e53846b5c39a1bdd42c80773fdc596aa8))
* **providers:** wrap entity drawers in ErrorBoundary ([eb85b90](https://github.com/Patricoaa/ERPGrafico/commit/eb85b903276e7db142242c960ba5a3b171a29f9e))
* **purchasing:** entregas a tiempo con tasa de cumplimiento real ([160336f](https://github.com/Patricoaa/ERPGrafico/commit/160336f278d7acaa1bbc2c0ffaf461cc2e9b57d8))
* **purchasing:** segmentation por rango/granularidad en hub + unificación de leyendas ([4f27a43](https://github.com/Patricoaa/ERPGrafico/commit/4f27a434b8f55c8b6b613aa13325206b5e2f906f))
* **purchasing:** swap payment and receipt steps in wizard ([da2eabf](https://github.com/Patricoaa/ERPGrafico/commit/da2eabfb031f73a0a10bffb0a8e7dbc2ee25926d))
* **RadioCard:** add decorative outer circle to RadioGroupItem and restore icons ([367d435](https://github.com/Patricoaa/ERPGrafico/commit/367d4351dc7531ec18fdb6a0287e56c38fbae70f))
* reemplazar indicador checked por CmykRing en RadioCard y ContactCardGrid ([f84a624](https://github.com/Patricoaa/ERPGrafico/commit/f84a624f1b0eb44d217869a81d9bc720f765afb0))
* refactor CreditLine as overdraft linked to TreasuryAccount ([45cdd57](https://github.com/Patricoaa/ERPGrafico/commit/45cdd5766a344204aabcf444f73052b627546aa9))
* register 15 entities in UniversalRegistry (backend search) ([394dde6](https://github.com/Patricoaa/ERPGrafico/commit/394dde6727120108db940dae2ac74d4bca80bdbf))
* remove credit-lines tab from bank center (Option B) ([cc3b6f1](https://github.com/Patricoaa/ERPGrafico/commit/cc3b6f1f9995bc9399c2548b1d242ce1e3b5c868))
* remove dead code — complete_hub_stage_task and _revert_tax_from_product_cost ([99cec34](https://github.com/Patricoaa/ERPGrafico/commit/99cec34f7efc8e5d5e3313f2f540e84abe80ff26))
* remove legacy OUTBOUND flow, add CardPendingCharge model, simplify unbilled charges ([089723e](https://github.com/Patricoaa/ERPGrafico/commit/089723e4b4474879e529b6819f7703d5b6a44c9e))
* remove mandatory transaction_number field from treasury payments ([10bdd00](https://github.com/Patricoaa/ERPGrafico/commit/10bdd0033acbc92eb807b207c1ba57241224521a))
* remove pagination from 22 master data viewsets + fix frontend types ([2542e86](https://github.com/Patricoaa/ERPGrafico/commit/2542e86c3972812bcf67b883134a8441f350b72d))
* **rust:** integración PyO3 para batch scoring de conciliación bancaria ([e790d02](https://github.com/Patricoaa/ERPGrafico/commit/e790d02438d8415e4748a7f922c85246a2189095))
* **sales:** migrate orders and notes to segmentation model ([1760264](https://github.com/Patricoaa/ERPGrafico/commit/17602646dbf9fcc6bd9e306d448200d8b7f320e5))
* **sales:** migrate POS Sessions and POS Terminals to createEntityActions ([8148860](https://github.com/Patricoaa/ERPGrafico/commit/8148860591454a8bc27df88fb478c4aec1876eaf))
* **sales:** per-session local IDs for DraftCart ([2cedcbe](https://github.com/Patricoaa/ERPGrafico/commit/2cedcbe8f93b3028c6bd13b076fb7a81f30fe5ff))
* **seed:** create CreditLine overdrafts for CHECKING accounts in demo data ([9c50341](https://github.com/Patricoaa/ERPGrafico/commit/9c503410afff3f9f6982c9142fc70fee3dae2868))
* **seed:** mejorar output de purge y seed con secciones, conteos y timing ([15bf5cd](https://github.com/Patricoaa/ERPGrafico/commit/15bf5cda470475d73d7fe633089728f2c6ff6ca8))
* **segmentation:** add basePeriod prop with date range picker (Rango) support ([36b44d6](https://github.com/Patricoaa/ERPGrafico/commit/36b44d6f5f5ac88ef3943b14adc067062950ebbb))
* **segmentation:** add basePeriod to 5 transactional views without date filter ([1187cb7](https://github.com/Patricoaa/ERPGrafico/commit/1187cb7a863bfe78447e76fbf982a37cf8885f08))
* **segmentation:** add SegmentationBar component and useSegmentation hook ([a2353c7](https://github.com/Patricoaa/ERPGrafico/commit/a2353c7f5d5d49b13095f2419ee1b99d8de38aba))
* **SegmentationBar:** wrap each segment in a contained group ([8b8c66d](https://github.com/Patricoaa/ERPGrafico/commit/8b8c66d789e1687b6374cb6bc3ea18b20efb9c09))
* **segmentation:** replace type:date with basePeriod in 4 transactional views ([78a6fd5](https://github.com/Patricoaa/ERPGrafico/commit/78a6fd58c1f4607367c210dd84e74ff257160f88))
* **settings+profile:** unificar patron visual Settings Gen A y extender a profile ([91784d6](https://github.com/Patricoaa/ERPGrafico/commit/91784d6b55a680aef757a1eb0512689a142511dd))
* **settings:** Fase 3 - agregar UI para pos_partner_withdrawal_account ([19640da](https://github.com/Patricoaa/ERPGrafico/commit/19640da42e8a6576c421909a7379bc5ab33d3716))
* **settings:** Fase 4 - agregar cuentas de Socios faltantes a UI ([39de8d3](https://github.com/Patricoaa/ERPGrafico/commit/39de8d32084c3e7a36ffd1c7dce411bd2d57d0a4))
* **settings:** migrate users settings to segmentation model ([521843a](https://github.com/Patricoaa/ERPGrafico/commit/521843ae71a560e5c5f9bc4c091f813e0d52da7a))
* **shared/LabeledContainer:** add tooltip prop inline in legend ([da3313a](https://github.com/Patricoaa/ERPGrafico/commit/da3313afb4eaf857d219d90cae76e09e78c3866d))
* **shared:** crear CmykRing como token reutilizable de círculos concéntricos ([ed9b49d](https://github.com/Patricoaa/ERPGrafico/commit/ed9b49dbbdfc79aafc0e639b2b60c3b370316a90))
* **shared:** create SectionHeader component and migrate treasury section headers ([698facd](https://github.com/Patricoaa/ERPGrafico/commit/698facda8c66d2b6df5afe4c95d309a623164237))
* **shared:** make ErrorBoundary flexible with variant and fallbackRender ([bbe98f0](https://github.com/Patricoaa/ERPGrafico/commit/bbe98f0137a679bad95e5455e22e186065e8c7bd))
* **shared:** migrar registration marks CSS a CmykRing + PrepressPanel ([51fa28b](https://github.com/Patricoaa/ERPGrafico/commit/51fa28bc0f33d20c549caded33b70fc04e414f4c))
* **shared:** replace BulkActionDock with ActionDock + visual refinements ([7c960df](https://github.com/Patricoaa/ERPGrafico/commit/7c960df609f7e8d2c05179b6843ca7f529b620ed))
* **shared:** wrap lazy transaction drawers in ErrorBoundary ([7a56b88](https://github.com/Patricoaa/ERPGrafico/commit/7a56b885053d921ecf93b721019a2666207a095d))
* **smartsearch:** homologar estética del dropdown con navheaders — bg-popover, shadow-floating, rounded-lg, items como cards con rounded-md + hover:bg-primary/5 ([6fe6d29](https://github.com/Patricoaa/ERPGrafico/commit/6fe6d29385ada693666b68bc0e30d7d93144c6f7))
* **ssr:** server-side data prefetching con HttpOnly cookie para LCP ([5af887c](https://github.com/Patricoaa/ERPGrafico/commit/5af887c5ec35c9bedd8a1705c550efc9c0efb933))
* **statements:** add pending charges + OCS refs to detail modal, richer descriptions, hide toolbar ([4a6c807](https://github.com/Patricoaa/ERPGrafico/commit/4a6c807ee2c8c8b1b012aebc1d63a72e42ee3bbe))
* **statements:** remove total-a-pagar column, add pay button in actions ([f81f492](https://github.com/Patricoaa/ERPGrafico/commit/f81f492a19a72c8fcbd3b7a0d4b6d338fff81e32))
* **StepHeader:** allow right aligned content and move OT selector in supplier step ([d34fdcf](https://github.com/Patricoaa/ERPGrafico/commit/d34fdcfbe46483b34a419b4490746c06ab401a3b))
* **StepHeader:** unify step titles across all checkout and note wizards ([9ae80d2](https://github.com/Patricoaa/ERPGrafico/commit/9ae80d2480334173ed2ad2a0fed280089d80c98c))
* **stock-report:** add SegmentationBar with warehouse, category, valuation and quantity range filters ([c6c1e69](https://github.com/Patricoaa/ERPGrafico/commit/c6c1e69bbd29937d4ed0a05d5c341e2bc44811f0))
* **TabBar:** reemplazar UnderlineTabs por TabBar con variante toolbar default ([08ae1b6](https://github.com/Patricoaa/ERPGrafico/commit/08ae1b631cdc15d766acdc91686017af3db90373))
* **tarjetas:** URL-sync tabs/TC selector, rename nav label to 'Tarjeta de crédito' ([38c6787](https://github.com/Patricoaa/ERPGrafico/commit/38c678764ce8c71b8a8efa49e844e5a25d0bae66))
* **tax:** minimaliza resumen F29 — remueve contenedor interno y usa separadores ([1235893](https://github.com/Patricoaa/ERPGrafico/commit/1235893ff552b8c67164748796cae14e1afe94ae))
* **tax:** payment methods alignment, F29 toast, status badges, and document upload ([251cbbf](https://github.com/Patricoaa/ERPGrafico/commit/251cbbfdd976e99013e94a60d2ba101785bdafa2))
* **tesourería:** migrar EntityStatsBottomSheet al modelo de paneles ([b2e1969](https://github.com/Patricoaa/ERPGrafico/commit/b2e1969f44c52a9da814d69bcbb2338eadbf657b))
* **tesourería:** mover subtabs de tarjeta al navheader y mejorar SmartSearch ([1202db1](https://github.com/Patricoaa/ERPGrafico/commit/1202db154700fea51cc44e289d33f93ddbccc60e))
* **toolbar:** add segmentation slot and showReset to DataTable + DataTableToolbar ([cee88f6](https://github.com/Patricoaa/ERPGrafico/commit/cee88f6cfaab2bd6b23e802bc7c8a36322af9505))
* **toolbar:** add visible container for view selector tabs ([070d521](https://github.com/Patricoaa/ERPGrafico/commit/070d5217322069ae86aaa6113cbdcc130e0ff748))
* **toolbar:** extract view selector into its own container ([47f117d](https://github.com/Patricoaa/ERPGrafico/commit/47f117d053ebb9c7fd7f2a79f0653bacf00edfb3))
* **toolbar:** increase gap between Row 1 and Row 2 (space-y-2 → space-y-3) ([0462266](https://github.com/Patricoaa/ERPGrafico/commit/046226665d114203210b92fd46ac463537a1d7c4))
* **toolbar:** migrar view toggle a shadcn Tabs + entity registry ([74e00f3](https://github.com/Patricoaa/ERPGrafico/commit/74e00f3b1389f9eb3f64fd7216a4bde66e297d33))
* **toolbar:** move view selector to Row 2, after sort button ([d8ea8ab](https://github.com/Patricoaa/ERPGrafico/commit/d8ea8ab3c32432dc1d26d1503825882eb37ebe50))
* **toolbar:** remove label from sort ghost button, use icon-only ([f7cb17e](https://github.com/Patricoaa/ERPGrafico/commit/f7cb17ef2eb5c613d7c3f3259ab3527e75c9e631))
* **treasury,production:** migrate remaining Category A views to createEntityActions ([7dbc6c9](https://github.com/Patricoaa/ERPGrafico/commit/7dbc6c93c6ad16ec5506a26ec57a681fc9914c5b))
* **treasury:** add card view for payment methods ([b529460](https://github.com/Patricoaa/ERPGrafico/commit/b52946041c6d5ad679332111a9269f2bfb8b5557))
* **treasury:** add default_deposit_account to PaymentTerminalProvider ([d29f65a](https://github.com/Patricoaa/ERPGrafico/commit/d29f65a8909e3f57b878c110b33969cec2e6db18))
* **treasury:** add INTEREST charge type to CardPendingCharge ([c2fdb04](https://github.com/Patricoaa/ERPGrafico/commit/c2fdb046e8035ad47e0c05ec326147578f4fc133))
* **treasury:** add ISSUED_CHECKS icon, move entidad externa to body, remove truncation ([e704ed8](https://github.com/Patricoaa/ERPGrafico/commit/e704ed813a3c17b3f791d3fbd09f49a3d9f5bdbf))
* **treasury:** add labels and spacing to accounts card center ([8086848](https://github.com/Patricoaa/ERPGrafico/commit/808684830ce9a96bd36fcf92c75a2d9fc751025c))
* **treasury:** add smart search, segmentation, bank filter, NV column and drawer to checks ([1d2aefa](https://github.com/Patricoaa/ERPGrafico/commit/1d2aefaae4d50fe4ad05261396630fbc0ea0d42b))
* **treasury:** agregar CHECK, DEBIT_CARD, CREDIT_CARD, CARD_TERMINAL a TreasuryMovement.Method ([cb9069d](https://github.com/Patricoaa/ERPGrafico/commit/cb9069ddcdd3210a471b37c4d149c53455f91bae))
* **treasury:** agregar credit_limit a TreasuryAccount y cupo disponible ([256d630](https://github.com/Patricoaa/ERPGrafico/commit/256d630bd7b986768bfaebf9ebc283aa76b93937))
* **treasury:** cambiar segmentación de estado a dropdown en batches de terminal ([339a265](https://github.com/Patricoaa/ERPGrafico/commit/339a26545c5d9cedcc595b2faff0696305cfdc2b))
* **treasury:** center flow indicator in movement card header ([f1322e2](https://github.com/Patricoaa/ERPGrafico/commit/f1322e2ebbf333aa3202de4621149f29f84a7c04))
* **treasury:** change account type segment to dropdown ([9bdf4cb](https://github.com/Patricoaa/ERPGrafico/commit/9bdf4cbd44ada032f8f8fe576c4df1aecea94724))
* **treasury:** change treasury movement icon from ArrowLeftRight to ArrowRightLeft ([dd75f88](https://github.com/Patricoaa/ERPGrafico/commit/dd75f88d69a2f69812d2a8c47bec78075cb729a2))
* **treasury:** completar smart search y segmentación en vistas del módulo ([33e8e59](https://github.com/Patricoaa/ERPGrafico/commit/33e8e591eda042fd823c347b4211f09442bffedb))
* **treasury:** dashboard forward-looking de cargos no facturados en EntityHubScreen ([fa9279e](https://github.com/Patricoaa/ERPGrafico/commit/fa9279ec8d88218633273e883f45b96d2da2f962))
* **treasury:** elevate SUB_VIEWS as sectionTabs in PageHeader, fix bank hrefs to preserve view ([16e8df6](https://github.com/Patricoaa/ERPGrafico/commit/16e8df681366f0da1e289fa000bfbabd7af8361e))
* **treasury:** extract PaymentMethodManagement to own file, card-only with multi-column ([1905b82](https://github.com/Patricoaa/ERPGrafico/commit/1905b82cab22830609505d5ee1414ba36a8229d3))
* **treasury:** hub analítico TC con segmentador por tarjeta y tabs decisionales ([b5f8931](https://github.com/Patricoaa/ERPGrafico/commit/b5f8931005091430e824a9d8344bf6d2a7f5de93))
* **treasury:** improve accounts card with icon, subtitle, and trailing balance ([3460663](https://github.com/Patricoaa/ERPGrafico/commit/3460663ae27890ca47a53702bf48dfedef3de79c))
* **treasury:** migrate BankAccountsSection headers to SectionHeader ([9893671](https://github.com/Patricoaa/ERPGrafico/commit/989367112916ac7c1533a6c1dfa190e32eacfd20))
* **treasury:** migrate ChecksView to createEntityActions ([24281f5](https://github.com/Patricoaa/ERPGrafico/commit/24281f57bc025bd6c9b1b706d906cc1e0f4c9275))
* **treasury:** migrate StatementsView to createEntityActions ([948fe20](https://github.com/Patricoaa/ERPGrafico/commit/948fe203c3bed301c1e4513d22d975f8b3c83c4e))
* **treasury:** move account code and bank to header center ([0a30823](https://github.com/Patricoaa/ERPGrafico/commit/0a308233f836e5c0a9e407064bceaf6a603fb32f))
* **treasury:** move flow to first row, remove redundant status badge in card ([bd39df4](https://github.com/Patricoaa/ERPGrafico/commit/bd39df4a73a2b3c2876daf49f511b579f28e7907))
* **treasury:** move flow to same row between title and amount ([c6a01c2](https://github.com/Patricoaa/ERPGrafico/commit/c6a01c2517e56675e730b450152bf5ef37516f7b))
* **treasury:** path-based cards subtab URL + CRUD drawer with ?modal=new/?selected= ([ce1af99](https://github.com/Patricoaa/ERPGrafico/commit/ce1af999ea51bb728ce067c0744b3f75a2cf3c3c))
* **treasury:** redesign movement card with type icons, ID title, payment method subtitle, centered flow ([068d070](https://github.com/Patricoaa/ERPGrafico/commit/068d070190c351e8b0ef22f0f2a45c5251fd56bb))
* **treasury:** rediseñar dashboard overview como panel compacto + fix credit_line_credit_limit ([fa5ab21](https://github.com/Patricoaa/ERPGrafico/commit/fa5ab2148b06231c294e0c9d723c6ec5ee35d304))
* **treasury:** rediseño overview banco con cards de cuentas, préstamos y cheques ([7c996c0](https://github.com/Patricoaa/ERPGrafico/commit/7c996c023e79ee2b9dc5901b0319b74238023ab1))
* **treasury:** remove BankMasthead from bank overview ([4b03ab6](https://github.com/Patricoaa/ERPGrafico/commit/4b03ab6500bb20db4373e247ecdc0b511c2d967e))
* **treasury:** remove StatCards from bank views, refactor EntityStatsBottomSheet to compose Drawer ([dd96e84](https://github.com/Patricoaa/ERPGrafico/commit/dd96e84a262919a3b5aa400c1d0f0f89f66cea95)), closes [#4](https://github.com/Patricoaa/ERPGrafico/issues/4)
* **treasury:** replace is_reconciled/date segments with payment_method dropdown in movements view ([35a8954](https://github.com/Patricoaa/ERPGrafico/commit/35a8954b13f8c0410fe03df3e6586b9ecac16a42))
* **treasury:** unificar PageSectionHeader en BankCenterDashboard, seg loans, subTabs cards ([42c7d4b](https://github.com/Patricoaa/ERPGrafico/commit/42c7d4be5e8c9449704e3e52d97bc1fcb7cddc35))
* **types:** add SegmentationDefinition types for toolbar segmentation ([5b21ad8](https://github.com/Patricoaa/ERPGrafico/commit/5b21ad8e9f6207a3105a8f04cabac82dad905971))
* **ui:** add card-accent-cmyk utility for vertical CMY gradient on card left edge ([f5981a5](https://github.com/Patricoaa/ERPGrafico/commit/f5981a5403ea2f8690cf6818583c32ab6d1b1bca))
* **ui:** add centralized RadioCard component for all radio selections ([4d52f2a](https://github.com/Patricoaa/ERPGrafico/commit/4d52f2aa4b044a30751d07041a169f45fa36d135))
* **ui:** add CMY gradient ribbon and ghost-cmyk button variant ([a1121f8](https://github.com/Patricoaa/ERPGrafico/commit/a1121f87be418eb45aa148668a80c71852b60e68))
* **ui:** add CMY gradient underline to TabBar underline variant ([7c35bea](https://github.com/Patricoaa/ERPGrafico/commit/7c35bea25b33c54e09e3cadf5b7b94aef5d83207))
* **ui:** add info, success, primary variants to Alert and migrate remaining 18 ad-hoc instances ([625aa16](https://github.com/Patricoaa/ERPGrafico/commit/625aa16ccb596c93b81d740046bde84f29e47586))
* **ui:** add warning variant to Alert component and migrate 10 ad-hoc instances ([9b39b03](https://github.com/Patricoaa/ERPGrafico/commit/9b39b03dccb2ca127ce90ef511ca56be3d82b1d8))
* **ui:** change wizard drawers to embedded boundary ([52552d4](https://github.com/Patricoaa/ERPGrafico/commit/52552d4df66b0c6547aee74c67c69fdbbc4a6738))
* **ui:** estandarizar hover/focus en cards con card-interactive + card-accent-cmyk ([9949b31](https://github.com/Patricoaa/ERPGrafico/commit/9949b310bf55ffba70dc56da84ca31d8c7461e91))
* **ui:** LabeledCheckboxGroup con columns y Checkbox indeterminate; unificar notched en drawers ([d7d9518](https://github.com/Patricoaa/ERPGrafico/commit/d7d95180b34ee69c05abdd34c5d8bae4e5be2e5b))
* **ui:** make CMY gradient the default ActionSlideButton variant ([fe58dca](https://github.com/Patricoaa/ERPGrafico/commit/fe58dca77f70038fa1e6666bbdd4fec0a11dd14c))
* **ui:** ModuleLauncher responsive con clamp() sizing ([4fdeaa8](https://github.com/Patricoaa/ERPGrafico/commit/4fdeaa86ea7f9c9cec1a9adf25c69973baf3af5c))
* **ui:** refine note wizard products step ([cf8ed10](https://github.com/Patricoaa/ERPGrafico/commit/cf8ed105cbcdd94d4a483fb934fedf596a666589))
* **ui:** render wizards as full screen drawers ([e29ba6f](https://github.com/Patricoaa/ERPGrafico/commit/e29ba6fe4f149a6da0b17e076d5d63901521d60b))
* unificar default_vat_rate como única fuente de verdad y mover configuración a Contabilidad > Configuración ([33418f2](https://github.com/Patricoaa/ERPGrafico/commit/33418f29b1b224145e09c62442d0dc11b1af28e1))
* unificar filtros toolbar en SegmentationBar — types extendidos, dynamic multiselect, custom segment, migración completa de facetedFilters y customFilters ([94f5fd2](https://github.com/Patricoaa/ERPGrafico/commit/94f5fd2170126f0cc6d431161bb637c3d3b0ccf8))
* varios cambios en progreso ([aa00d59](https://github.com/Patricoaa/ERPGrafico/commit/aa00d5985be6dd6109d0bca3b7f417671915c86a))
* **view-helpers:** add createCardGroupLoadingView with SkeletonShell for grouped card views ([c4c94ac](https://github.com/Patricoaa/ERPGrafico/commit/c4c94ac6a0fdfd4ad6be752e2013c697f60ae8ed))
* **workflow:** mejora UX/UI del TaskInbox ([de1953c](https://github.com/Patricoaa/ERPGrafico/commit/de1953c2301e9fb2346991e7b35675c332648fac))

## [0.2.0](https://github.com/Patricoaa/ERPGrafico/compare/v0.1.23...v0.2.0) (2026-06-10)


### ⚠ BREAKING CHANGES

* **treasury:** deprecación definitiva de DEBIT_CARD/CHECKBOOK como tipos de cuenta

### 🧪 Testing

* **treasury:** gasto con tarjeta de crédito aumenta el pasivo (F3.1) ([977219f](https://github.com/Patricoaa/ERPGrafico/commit/977219f628db687faa2818a77a92c88dd0d0e20e))


### 🚀 Maintenance

* **treasury:** migración 0056 para bank_provisioned en TreasuryAccount y PaymentMethod ([bd9fa59](https://github.com/Patricoaa/ERPGrafico/commit/bd9fa594549e16fa711551923b26b61917e0d689))


### 📚 Documentation

* ADR-0036 Centro de Bancos + actualización fase 5 transversal — F5.5 ([df0d436](https://github.com/Patricoaa/ERPGrafico/commit/df0d43659ad5cf991ea1bb4461d1e8c2db1e8f30))
* **adr:** renumber loan-charges ADR 0042 → 0045 (collision with card P0) ([475c04b](https://github.com/Patricoaa/ERPGrafico/commit/475c04ba23866d262ea202a61c372561da2636a1))
* **architecture:** ADR-0038 seed del puente de Cheques en Cartera ([dac278e](https://github.com/Patricoaa/ERPGrafico/commit/dac278e6b38e5141fa32fdf4bf05464f0d504412))
* **bancos:** ADR-0033 + state-map + entity-identity + api-contracts (F2.13) ([2f71d7f](https://github.com/Patricoaa/ERPGrafico/commit/2f71d7f99b989e3587f05e9655b358947309bae5))
* **bancos:** avance Fase 1 (F1.3/F1.4/F1.5 hechos) + procedimiento F1.1 ([3c5a7fd](https://github.com/Patricoaa/ERPGrafico/commit/3c5a7fd0565db0144e9caaa33e5e2d25ed266309))
* **bancos:** objetivos, commits por fase y contratos del proyecto ([b1e5b25](https://github.com/Patricoaa/ERPGrafico/commit/b1e5b25e31d2866362fbf41304f2c6140b17ae36))
* **bancos:** registrar commit F1.2 (0fd14785) en tabla Avance ([4d28407](https://github.com/Patricoaa/ERPGrafico/commit/4d2840770368fc80978dd0d312542a97336d1cd4))
* **bancos:** registrar commits F2.1–F2.10 en tabla Avance (fase-2) ([8079cd4](https://github.com/Patricoaa/ERPGrafico/commit/8079cd4e66784a0d93e5d533b95f981758a963dc))
* **bancos:** roadmap completo de gestión bancaria (50-audit/bancos) ([edc4a28](https://github.com/Patricoaa/ERPGrafico/commit/edc4a28d68d31a47c1efb4e2ef0862484ac5a9d4))
* **legacy-migration:** documentación completa para importar 7.960 NVs desde ordenes_dump ([51d97c6](https://github.com/Patricoaa/ERPGrafico/commit/51d97c6181db68f2d47fd90e666acf2fe458e9b6))
* **treasury:** ADR-0034 tarjeta de crédito estado/pago + fase-3 completa ([b2ed0fc](https://github.com/Patricoaa/ERPGrafico/commit/b2ed0fc58bb19f02ea764f122d4a7342ff7b3615))
* **treasury:** ADR-0035 + state-map + fase-4 complete ([8febb22](https://github.com/Patricoaa/ERPGrafico/commit/8febb22370f1ffffd623d6017e1b22e6d5469264))
* **treasury:** ADR-0035 update with F4.4 CHECK orchestrator integration ([df0633d](https://github.com/Patricoaa/ERPGrafico/commit/df0633ded884cc4ebe349407c3b1d714f75ac49d))
* **treasury:** api-contracts F4.4 CHECK orchestrator params ([2b0f9f9](https://github.com/Patricoaa/ERPGrafico/commit/2b0f9f9cd19bd3aa39761f4d47439b8b1abd31d5))


### ⚙️ Refactors

* **drawer:** ActivitySidebar padding fix, NotchedButton, tabs border, barcode button ([9a40fdb](https://github.com/Patricoaa/ERPGrafico/commit/9a40fdb782151384d69dc86307c9ff5b2815eb87))
* move close button inside PanelHeader flex, normalize panel padding ([4652c8f](https://github.com/Patricoaa/ERPGrafico/commit/4652c8fb7d5d8661e47763aa0fe1ae5bc3d5e416))
* **pos-terminal:** uniformizar selector de métodos de pago y reflejarlos en la card view ([5a7e04d](https://github.com/Patricoaa/ERPGrafico/commit/5a7e04d60a8cef3e06e4640632b275ca1572409b))
* **sheet:** move panel-surface styles to base SheetContent, remove overrides and inner wrappers ([143ec6c](https://github.com/Patricoaa/ERPGrafico/commit/143ec6c043f183b2d3b2f87de3c215486735e381))
* **treasury:** BankManagement muestra overview por banco en tabla ([75acf31](https://github.com/Patricoaa/ERPGrafico/commit/75acf3135e852c44a5c7eb5bcbbc40f939e74f6c))
* **treasury:** cheque cleanup — remove endorsement (ADR-0039) + bounce/void invoice demotion (ADR-0040) + card view ([945db2c](https://github.com/Patricoaa/ERPGrafico/commit/945db2c8bede8f13c9856f9a7b5f3442bae4e2d8))
* **treasury:** compactar columnas de lista de préstamos y filtrar total desembolsado solo pagado ([6452c39](https://github.com/Patricoaa/ERPGrafico/commit/6452c39c3b29ae6d006f04119ff47342b69c08e6))
* **treasury:** deprecación definitiva de DEBIT_CARD/CHECKBOOK como tipos de cuenta ([0fd1478](https://github.com/Patricoaa/ERPGrafico/commit/0fd1478573555bb13636ccee1ba8eeb26902aed6))
* **treasury:** eliminar rutas antiguas y simplificar navegación ([42d5588](https://github.com/Patricoaa/ERPGrafico/commit/42d5588798eb3e4325ee352d27967a673a9d34c1))
* **treasury:** migrate bank routing to URL segments with full nav hierarchy ([f0ee027](https://github.com/Patricoaa/ERPGrafico/commit/f0ee027539b04a4982d517783e16fce173864741))
* **treasury:** normalizar Cheque como PaymentMethod real, eliminar POSTerminal.allows_check ([c41fd02](https://github.com/Patricoaa/ERPGrafico/commit/c41fd025bb3886c271ce4306a88448aaab459e39))
* **treasury:** remove monthly rate from credit card installments selector ([cf20ff2](https://github.com/Patricoaa/ERPGrafico/commit/cf20ff253fa6993a1ed5ccbef21f1e60101b40d2))
* **treasury:** remove refinancing, add editable payment amounts and PrepayLoanModal ([dd9a2a7](https://github.com/Patricoaa/ERPGrafico/commit/dd9a2a74649dfd6e0a9d5e3aa1e9e308b722e26f))
* **treasury:** remove StatCards from checks/loans/cards tabs and use full viewport height ([2cdf91c](https://github.com/Patricoaa/ERPGrafico/commit/2cdf91c8e4f4780f1a34da023fa102bc0251e365))
* unificar acciones 'view' y 'detail' en una sola con icono FileText ([55212f5](https://github.com/Patricoaa/ERPGrafico/commit/55212f5a3ae17b6aa10c71a36a518a8ddd0a5b6a))


### ✨ Features

* **accounting:** añadir cuentas puente de Cheque al CoA IFRS ([314099b](https://github.com/Patricoaa/ERPGrafico/commit/314099b307fe0e2717bb8dc70a1f28c5328a43c2))
* **cheques:** completar ciclo de vida de cheques propios y de terceros ([3384efc](https://github.com/Patricoaa/ERPGrafico/commit/3384efc628541c2e5b6477c1ee48143936aeb9d8))
* **cheques:** hardcodear método CHECK en ventas + control vía POS ([8a714cf](https://github.com/Patricoaa/ERPGrafico/commit/8a714cf396eb051635acf8433facbd55838e262e))
* **drawer:** alinear PaymentDrawer al patrón estándar y agregar mode prop a todos los CRUD drawers ([e229b93](https://github.com/Patricoaa/ERPGrafico/commit/e229b938fe18e6988ae9ca0f238919bfea232677))
* **drawer:** mejorar jerarquía visual de colores en drawers (dark/light) ([0d99392](https://github.com/Patricoaa/ERPGrafico/commit/0d9939209c71f17e7a7b3f0e62d385f3b03e71e1))
* **finances:** modelo IndicatorValue (UF/UTM/USD) + carga manual y feed ([8f88ced](https://github.com/Patricoaa/ERPGrafico/commit/8f88cedc6b9e39c00ed1e2ccc4e700ff79442ec0))
* **settings:** cuenta 'Cheques en Cartera' en panel de Tesorería ([484d58e](https://github.com/Patricoaa/ERPGrafico/commit/484d58ee7f89cf5b1050e57878441d89a0413779))
* **settings:** cuentas de gasto financiero (intereses, seguros) — F5.1 ([809c2c8](https://github.com/Patricoaa/ERPGrafico/commit/809c2c81f6e027a1db263c38865f569a11e2292e))
* **setup:** demo data con F5.1 + cuentas únicas + banco archivado + tarjeta ([2c7d0ec](https://github.com/Patricoaa/ERPGrafico/commit/2c7d0ecb1f7b72ca18c3d4b1e1083476d4f9a5f8))
* **treasury-ui:** mostrar próximas cuotas del cronograma en cargos no facturados ([686ebf0](https://github.com/Patricoaa/ERPGrafico/commit/686ebf0935a4a3c55566d830f5229b826891f27c))
* **treasury:** add card view + persistent toolbar/pagination to bank loans & cards ([5d38ac2](https://github.com/Patricoaa/ERPGrafico/commit/5d38ac2520e3cbd872f481652e2d7c144a78389b))
* **treasury:** add installments selector for credit card payments in hub ([82df777](https://github.com/Patricoaa/ERPGrafico/commit/82df777c0405b39fd16d2602a04560198931948a))
* **treasury:** agregar filtro desplegable 'Cargos del mes' / 'Todos los cargos' en vista de cargos no facturados ([4ad8638](https://github.com/Patricoaa/ERPGrafico/commit/4ad8638d22fe360d02e6c36b2870b9c30fdb9c61))
* **treasury:** agregar StatementsClientView para tarjetas de crédito ([5c89bf5](https://github.com/Patricoaa/ERPGrafico/commit/5c89bf514ebc99302917058788491e2b240367fe))
* **treasury:** API + UI estados de cuenta de tarjeta de crédito (F3.5) ([d4cc606](https://github.com/Patricoaa/ERPGrafico/commit/d4cc6060d226973719cc5d60728a541e1a9b579a))
* **treasury:** API REST de créditos bancarios (F2.11) ([b694177](https://github.com/Patricoaa/ERPGrafico/commit/b694177219c41e05a744227aa30e29eeb5011277))
* **treasury:** archive/restore de bancos con BankDeletionService ([f486a9a](https://github.com/Patricoaa/ERPGrafico/commit/f486a9a87f2f0c3a04f84e09d06e41006bcff822))
* **treasury:** assert post-creación en setup_demo_data para vínculo TUU ([70271f0](https://github.com/Patricoaa/ERPGrafico/commit/70271f0d557b96b62cd5b36f82c746a21c1a5df9))
* **treasury:** auto-crear cuenta BRIDGE en proveedor terminal + refactor ProviderDrawer ([97ab633](https://github.com/Patricoaa/ERPGrafico/commit/97ab633770ec137e7b9eef0571b8fe9e4d448a78))
* **treasury:** auto-provisión de la cuenta puente Cheques en Cartera ([bfd11ea](https://github.com/Patricoaa/ERPGrafico/commit/bfd11ea0f7c0e35291c2c4f71411a353c215d9df))
* **treasury:** bank center toolbar/pagination + reconciliation page overflow ([e6d228a](https://github.com/Patricoaa/ERPGrafico/commit/e6d228aca44535aa0020c1559c53aa9cb495faae))
* **treasury:** CardService — intereses/comisiones + pago del estado de cuenta (F3.3+F3.4) ([fa8b526](https://github.com/Patricoaa/ERPGrafico/commit/fa8b526b650b835f38e6c7adf936555f42834f19))
* **treasury:** cartera de cheques recibidos con cuenta puente ([47bf7a3](https://github.com/Patricoaa/ERPGrafico/commit/47bf7a3a7302b265b4cc41383c69517474f34632))
* **treasury:** Celery tasks para devengo de interés y alertas de cuotas (F2.9+F2.10) ([b397da0](https://github.com/Patricoaa/ERPGrafico/commit/b397da0d0cb321a5efe46c38d99777d9f070b010))
* **treasury:** Centro de Bancos — F5.2 ([9bf8fe7](https://github.com/Patricoaa/ERPGrafico/commit/9bf8fe7ec2411e3b2923c3d7676cd08980b7e01c))
* **treasury:** columnas Banco y Proveedor de Terminal en vista de cuentas ([e0cddb4](https://github.com/Patricoaa/ERPGrafico/commit/e0cddb4e4d65751bddcd0b3c57f88c221529d3f7))
* **treasury:** compras en tarjeta en cuotas con interés explícito (ADR-0043) ([ca3656a](https://github.com/Patricoaa/ERPGrafico/commit/ca3656ac8b5f2f5386cd1d43ff70f5c374afc9a1))
* **treasury:** configurable loan charges — opening fee, stamp tax, penalty (backend) ([e696c2a](https://github.com/Patricoaa/ERPGrafico/commit/e696c2a2efcb07d1995da746c4f1a7efdecf858a))
* **treasury:** DataTable amortización, balance cascade, prepago y modal readonly ([b6485b7](https://github.com/Patricoaa/ERPGrafico/commit/b6485b7eb3323014e41eb70cd8f6c880412c7008))
* **treasury:** dedicated LOAN treasury account type for loan liabilities (ADR-0041) ([271f707](https://github.com/Patricoaa/ERPGrafico/commit/271f707e31ef7ec185ec888d27dab204d07b015b))
* **treasury:** exponer terminal_providers en serializer de TreasuryAccount ([439d35a](https://github.com/Patricoaa/ERPGrafico/commit/439d35a3f6f54879e5941b6fbd9e7e81f27ce5b8))
* **treasury:** expose hidden config sub-tabs in nav ([1cbf4dc](https://github.com/Patricoaa/ERPGrafico/commit/1cbf4dc63ce7de6bf74784788d9079298924495d))
* **treasury:** F4.1+F4.2 emisión, cobro y endoso de cheques ([86401db](https://github.com/Patricoaa/ERPGrafico/commit/86401dbaa96aa8be1241b6ff0ef28b8be789579c))
* **treasury:** F4.3 chequera con folios correlativos ([82b3409](https://github.com/Patricoaa/ERPGrafico/commit/82b34095d9b6bfbce80e158a5f760ff52a64c013))
* **treasury:** F4.4 integración del método CHECK crea entidad Check ([8139c46](https://github.com/Patricoaa/ERPGrafico/commit/8139c46a24902c0728851bedec32b88fb8554af0))
* **treasury:** F4.5 KPIs de cartera y depósitos en tránsito (UI) ([9ba8962](https://github.com/Patricoaa/ERPGrafico/commit/9ba89621e68b7a364aba1fc18ea62ee0e218bb92))
* **treasury:** F4.6 alertas Celery de cheques por vencer/en tránsito ([6de75b7](https://github.com/Patricoaa/ERPGrafico/commit/6de75b7656d9ca34f7ea9284b651026e14b6ecf8))
* **treasury:** facturación de cargos TC con desglose por grupo de compra + cuotas ([7e8e708](https://github.com/Patricoaa/ERPGrafico/commit/7e8e708319f42d67372f17499820531e537ab957))
* **treasury:** fusionar Banco y Proveedor en columna 'Entidad Externa' ([d55ee33](https://github.com/Patricoaa/ERPGrafico/commit/d55ee33047fe8a7ae97c8518d1a9f2a05d71db34))
* **treasury:** habilitar Cheque como método vendible en POS demo ([84b28e8](https://github.com/Patricoaa/ERPGrafico/commit/84b28e89bc6e7186a9e06327ed418ecacee9775c))
* **treasury:** integrate CREDIT_CARD method in payment selector for purchases ([e1b361c](https://github.com/Patricoaa/ERPGrafico/commit/e1b361caa1fb05bd0fd517aff1f521f2fbb9b0e4))
* **treasury:** loan charges UI + ADR-0042 (opening fee, stamp tax, penalty) ([6fbf02e](https://github.com/Patricoaa/ERPGrafico/commit/6fbf02e91f4250766892f01f87a6cc1858264f12))
* **treasury:** loan creation drawer UX ([03613a2](https://github.com/Patricoaa/ERPGrafico/commit/03613a217584ba6711f5c7ca6bd374a4ed367573))
* **treasury:** loan lifecycle improvements ([f49bbe2](https://github.com/Patricoaa/ERPGrafico/commit/f49bbe2cb5edfcabaef9e192a08005f55960b2ae))
* **treasury:** LoanDisburseDrawer with hybrid expense account override ([14c177a](https://github.com/Patricoaa/ERPGrafico/commit/14c177aa6f172210da9b91dc20e0acf9fcfeb60b))
* **treasury:** LoanService (amortización + desembolso + pago CLP/UF + prepago + refi) ([8b8f7bd](https://github.com/Patricoaa/ERPGrafico/commit/8b8f7bdd7abae43865f3be4bba2ba35310a858df))
* **treasury:** modelo CreditCardStatement + entity-registry (F3.2) ([85dc619](https://github.com/Patricoaa/ERPGrafico/commit/85dc6199a924ec55647e64508e1da95d6015c32d))
* **treasury:** modelos BankLoan + LoanInstallment (créditos bancarios) ([ace7a82](https://github.com/Patricoaa/ERPGrafico/commit/ace7a82fb3ad180ea62448c5b1fe8b20be64c3dc))
* **treasury:** P0 contable tarjeta de crédito (ADR-0042) ([1b39805](https://github.com/Patricoaa/ERPGrafico/commit/1b39805bcae70b6560b3df8636d33f25c821e140))
* **treasury:** pagos parciales e interés punitorio tarjeta (ADR-0044) ([66b3ded](https://github.com/Patricoaa/ERPGrafico/commit/66b3dedbb39e85917c31ec4b601445221756b749))
* **treasury:** pre-cablear AccountingSettings y mostrar puente de Cheque en seed ([6f0df73](https://github.com/Patricoaa/ERPGrafico/commit/6f0df73aeda8b51fdc0388a94e6ceae5ce5b8daf))
* **treasury:** proyección de flujo de caja con vencimientos + alerta unificada — F5.3/F5.4 ([b706b3d](https://github.com/Patricoaa/ERPGrafico/commit/b706b3d3b7d89938978bcb0013501cdfd294f994))
* **treasury:** reestructuración Centro de Bancos y mejoras de UX ([57556ad](https://github.com/Patricoaa/ERPGrafico/commit/57556ad500742551e9b33cf0e75854e57d7266a6))
* **treasury:** reestructuración de navegación del módulo ([ef05583](https://github.com/Patricoaa/ERPGrafico/commit/ef055832cc1c58e8a3acb1873dffedcf3d628561))
* **treasury:** separar columnas ID/N° operación, agregar total desembolsado y cuota 0 ([db7f79f](https://github.com/Patricoaa/ERPGrafico/commit/db7f79f2ad1ea1d4899146bd688e0b0d852d3673))
* **treasury:** separar detalle de tabla amortización, agregar vista previa en creación ([c4452f6](https://github.com/Patricoaa/ERPGrafico/commit/c4452f6683104f376b97f3584301e19c5a4c230d))
* **treasury:** show estimated late-payment penalty in pay-installment modal ([d48f0b8](https://github.com/Patricoaa/ERPGrafico/commit/d48f0b892de54c5c102ae56263ada4215299b171))
* **treasury:** solicitar cuenta contable en wizard de creación de bancos ([2cbc5ff](https://github.com/Patricoaa/ERPGrafico/commit/2cbc5ff910854c1606dbde563f4aeee893263f4f))
* **treasury:** tarjeta de crédito propia como cuenta de pasivo ([294c15e](https://github.com/Patricoaa/ERPGrafico/commit/294c15e8a8dbadbcf3690ff909945e07723b093c))
* **treasury:** taxonomía de dos capas — cuentas vs formas de pago ([0c06473](https://github.com/Patricoaa/ERPGrafico/commit/0c064735433bca2e4a58d7fe5fe197940d82461b))
* **treasury:** TC uso = 1 movimiento/asiento + cuotas vía statement (ADR-0046) ([56c68a3](https://github.com/Patricoaa/ERPGrafico/commit/56c68a3a2f26df5f9604b6372112466a9a5ac040))
* **treasury:** UI de archive/restore para bancos ([cb44f83](https://github.com/Patricoaa/ERPGrafico/commit/cb44f83c24925ac9f19aa34d90004c790750394f))
* **treasury:** UI de créditos bancarios (F2.12) ([a11b9de](https://github.com/Patricoaa/ERPGrafico/commit/a11b9de2fa60cf20e54429a683a5a83d213a44c9))


### 🐛 Bug Fixes

* **JournalEntryDrawer:** ocultar add/delete/hover en modo readonly, fondo muted en inputs disabled ([0c4c971](https://github.com/Patricoaa/ERPGrafico/commit/0c4c971886d965bd2f8998db0e0ddca3cf7f3d6e))
* mejorar registro de cheques — check_bank_id en checkout compras, validaciones y serializer ([c311c03](https://github.com/Patricoaa/ERPGrafico/commit/c311c03fbe951a09d9d75a4997eaa65df256a27a))
* **pos:** habilitar selección de Cheque en checkout sin exigir cuenta de tesorería ([864f0d8](https://github.com/Patricoaa/ERPGrafico/commit/864f0d8e72010929b6b38cd690b88959c32a6efa))
* resolve POS blank screen on new tab ([cb834e2](https://github.com/Patricoaa/ERPGrafico/commit/cb834e26e627d01ee95fec020fd4ef75b106d489))
* **shared:** remove max-w constraint from EmptyState description to allow multi-line text ([a0c0bc2](https://github.com/Patricoaa/ERPGrafico/commit/a0c0bc27dcbfd7cbb084bb3095e1c5bdcbc83799))
* **treasury+infra:** enable test suite execution for Onda 3 ([eff7aae](https://github.com/Patricoaa/ERPGrafico/commit/eff7aae5ee9f10380b84d1b93696668eb6a8b9fb))
* **treasury:** add migration 0059 convert merchant to bridge ([6d0afb8](https://github.com/Patricoaa/ERPGrafico/commit/6d0afb8ed223836e772db72333ca378131670cea))
* **treasury:** asegurar altura completa en todas las vistas de tesorería ([f890f72](https://github.com/Patricoaa/ERPGrafico/commit/f890f7230adf8fd529c3dff6a1e0855ff95015bc))
* **treasury:** auditar y auto-reparar vínculo proveedor↔cuenta puente ([b5a079c](https://github.com/Patricoaa/ERPGrafico/commit/b5a079c23088d9240d27eae65e646d60aa5f6744))
* **treasury:** book balanced disbursement entry for bank loans ([e89691c](https://github.com/Patricoaa/ERPGrafico/commit/e89691ca605c94805577ee578fa5fbe1084a9996))
* **treasury:** correct bank overview total_loan_debt aggregation ([1c9efe7](https://github.com/Patricoaa/ERPGrafico/commit/1c9efe73c81a8f2339b37741a31aede7420345d9))
* **treasury:** corregir asientos contables del ciclo de compra con TC ([900c544](https://github.com/Patricoaa/ERPGrafico/commit/900c544908e2e7c6d2eba2ee0493c34e94b39a74))
* **treasury:** corregir wizard de banco y dropdown MultiSelect en modales ([4b4d670](https://github.com/Patricoaa/ERPGrafico/commit/4b4d67011962b5aa1edea33f0b9073a6a8038518))
* **treasury:** credit card account selector + accounting entries ([6a728b6](https://github.com/Patricoaa/ERPGrafico/commit/6a728b64bea88d5c639f8bc8f9bfa1d0771427ee))
* **treasury:** eliminar tipo MERCHANT (Cuenta Recaudadora) ([a7185bb](https://github.com/Patricoaa/ERPGrafico/commit/a7185bb6fea173a9ec69d0407fa50742ce72f987))
* **treasury:** empty Select.Item value in loan modals ([1ac249a](https://github.com/Patricoaa/ERPGrafico/commit/1ac249a16aa25874f2d4a64f43c0c1703df726d4))
* **treasury:** exponer bank_treasury_account en ProviderDrawer ([5df1a1b](https://github.com/Patricoaa/ERPGrafico/commit/5df1a1b620cdac2fe034b1e2d3c0d9ca81266f5c))
* **treasury:** fix editable inputs and modal footer placement ([a6a299d](https://github.com/Patricoaa/ERPGrafico/commit/a6a299d3fbfb3e7b534d79c835614748fa8c8d64))
* **treasury:** invalidate allowed-payment-methods cache after PaymentMethod create/update/delete ([87486d4](https://github.com/Patricoaa/ERPGrafico/commit/87486d4b56f2a7bf24dc4981c67e27eb6d9cadff))
* **treasury:** keep loan journal entries balanced in whole pesos ([ab6e826](https://github.com/Patricoaa/ERPGrafico/commit/ab6e8268b38c6ed256a810cc525ebf5c5c23d148))
* **treasury:** migración 0057 — db_default en bank_provisioned ([5b624f1](https://github.com/Patricoaa/ERPGrafico/commit/5b624f14eaa233449837f438d5a6740cfbccd4ff))
* **treasury:** move tax amount before JournalItem creation to prevent unbalanced entries ([c46f624](https://github.com/Patricoaa/ERPGrafico/commit/c46f6249a6da7ada1f6abc59a232df279220d782))
* **treasury:** normalizar date string en create_card_purchase ([3a79d4e](https://github.com/Patricoaa/ERPGrafico/commit/3a79d4e5760d90e9955d55e1714cb8b06590464e))
* **treasury:** pasar provider completo al EntityBadge → view-mode drawer ([08de7b7](https://github.com/Patricoaa/ERPGrafico/commit/08de7b716dcc5a0000e5cc8d633e40345bb37081))
* **treasury:** registrar treasury.check en ENTITY_REGISTRY + state-map ([6a3b16a](https://github.com/Patricoaa/ERPGrafico/commit/6a3b16af7285cb77eb2d7f40983457fce721ab1a))
* **treasury:** remove duplicate 'Tipo' column from accounts table ([f013ab5](https://github.com/Patricoaa/ERPGrafico/commit/f013ab5ed6d5d84192d0e43d3f805073d78f6c45))
* **treasury:** separar filtro del toolbar de botones de accion ([8112662](https://github.com/Patricoaa/ERPGrafico/commit/81126622de63027925926d01a8f8287757d2e727))
* **treasury:** Style.NOTCHANGING → Style.NOTICE en audit command ([fcbeab5](https://github.com/Patricoaa/ERPGrafico/commit/fcbeab50246d11958c512a2f3f0f180d5b1d6cb1))
* **treasury:** unificar cuotas y cargos no facturados en un solo DataTableView + filtrar preview por cut_off_date ([f3b2d53](https://github.com/Patricoaa/ERPGrafico/commit/f3b2d53081643b896e8cb41210a7646cc30c83df))
* **treasury:** usar rightButtonGroupAction en vez de createAction para consistencia visual con toolbar ([b00632a](https://github.com/Patricoaa/ERPGrafico/commit/b00632a60bdadc7be65c4374d0d46d2b476871bf))
* **treasury:** wizard de bancos — cuenta contable obligatoria e idempotencia ([68f4b63](https://github.com/Patricoaa/ERPGrafico/commit/68f4b63aaa1dc14a13dac12022fa741bf423eb12))
* **ui:** eliminar opacidad en disabled state, mantener texto a color completo ([7b70457](https://github.com/Patricoaa/ERPGrafico/commit/7b70457260274ccb4ea31a74597d7fad186c14e0))
* **ui:** estandarizar bordes, sombras y radius en toolbar del DataTable ([fe6f747](https://github.com/Patricoaa/ERPGrafico/commit/fe6f747e11ac1a21167ff80b48f5bc473c7ad7ce))
* **ui:** use --muted for notched-field background to create proper input/surface hierarchy ([d48820d](https://github.com/Patricoaa/ERPGrafico/commit/d48820d89dfb41c395994cffbd6b83fe047a5ee5))
* unify MoneyDisplay usage — remove anti-patterns and redundant props ([7585605](https://github.com/Patricoaa/ERPGrafico/commit/75856056c1e47650f77eec1ea96ed81d5e4c92f2))

### [0.1.23](https://github.com/Patricoaa/ERPGrafico/compare/v0.1.22...v0.1.23) (2026-06-02)


### ✨ Features

* **search:** texto libre sin prefijo + sugerencia de búsqueda general ([b835f4f](https://github.com/Patricoaa/ERPGrafico/commit/b835f4fe45c9a9b3a24b1a013f1c0eea2f1fe524))

### [0.1.22](https://github.com/Patricoaa/ERPGrafico/compare/v0.1.21...v0.1.22) (2026-06-01)


### ✨ Features

* estandarización de layout fluido, ESLint rules, refactors y mejoras en shared components ([a8ab066](https://github.com/Patricoaa/ERPGrafico/commit/a8ab06614878e1dacb5b79091e5d89188d6c46d4))
* **frontend:** fluid responsive layout — tokens, grids, sidebar ([f6e39dd](https://github.com/Patricoaa/ERPGrafico/commit/f6e39ddc7766424999a2e24592e116318537c3b7))


### 🐛 Bug Fixes

* **frontend:** alinear bordes y sombras de main y paneles laterales via [@utility](https://github.com/utility) panel-surface ([fee0df1](https://github.com/Patricoaa/ERPGrafico/commit/fee0df1f03f1896e792d10562bcf4b13df43375e))
* **layout:** estandarizar layout fluido, alturas, padding de paneles y empty states ([63a60ef](https://github.com/Patricoaa/ERPGrafico/commit/63a60ef2e22d6b678baa9e37c652e3845939df4f))
* **shared:** align EmptyState icon card and SmartSearchBar styling ([9224b19](https://github.com/Patricoaa/ERPGrafico/commit/9224b19f3073a411551e240c0398d09494705f36))
* **types:** resolve 52 TypeScript errors + refactor P3 set-state-in-effect ([0f4584e](https://github.com/Patricoaa/ERPGrafico/commit/0f4584e2b8dc371de884c9727810f20de654fc75))


### ⚙️ Refactors

* **production:** migrate WorkOrderWizard from BaseModal to embedded bottom Drawer ([3d023c0](https://github.com/Patricoaa/ERPGrafico/commit/3d023c08ea1fd4dc73d464424b886fd76d271abf))

### [0.1.21](https://github.com/Patricoaa/ERPGrafico/compare/v0.1.20...v0.1.21) (2026-06-01)


### 💅 Styling

* **production:** standardize current_stage column to use minimal industrial label ([a3985ae](https://github.com/Patricoaa/ERPGrafico/commit/a3985ae9343492a6b45f19a7d820902b000be204))
* **ui:** fix vertical alignment and increase badge legibility (11px mono) ([7d04bdb](https://github.com/Patricoaa/ERPGrafico/commit/7d04bdb6a3cadf5818b7c1b8dac700f32cedaec5))
* **ui:** unify badges to pill style with mono font and matched heights ([5dd319d](https://github.com/Patricoaa/ERPGrafico/commit/5dd319d7e3440f7ca1b4a7739cf2247d51d84f27))


### ⚙️ Refactors

* (treasury / purchasing) fsd layer ([9e93d5f](https://github.com/Patricoaa/ERPGrafico/commit/9e93d5ffb594669f376d87c0ecfeb1c772a34752))
* **billing:** fsd data layer sweep — 5 component files migrated ([95af578](https://github.com/Patricoaa/ERPGrafico/commit/95af57841345fb85aa5ce5040a3d721d2aa1aff9))
* eliminar SimpleTable y cambiar fondo sticky header embedded a transparente ([70bad87](https://github.com/Patricoaa/ERPGrafico/commit/70bad878e47720727cdf1a5477b30382fc2a2504))
* **features:** remove `x.results || x` envelope-discard smell ([4662578](https://github.com/Patricoaa/ERPGrafico/commit/46625787dc873cea16ac4c1cb228df3a91b44767))
* **frontend:** enforce DataCell contract compliance across codebase ([0658b30](https://github.com/Patricoaa/ERPGrafico/commit/0658b30dace8eeb8efb7f069be920704badeda4c))
* **frontend:** extend entity drawer registry to all entities with drawers ([1eef533](https://github.com/Patricoaa/ERPGrafico/commit/1eef5330ad506940f4131302c52088f65f593f3f))
* **frontend:** migrate ad-hoc DataTable cells to DataCell contract ([c11c6a7](https://github.com/Patricoaa/ERPGrafico/commit/c11c6a776f645d835dfcb251aee65777614a0344))
* **frontend:** normalize drawer grids and widths per complexity tier ([663f122](https://github.com/Patricoaa/ERPGrafico/commit/663f1220d145de5edf05f1345cef12c7f12e24a5))
* **frontend:** replace TransactionViewModal with dual-mode entity drawers ([b55f9d9](https://github.com/Patricoaa/ERPGrafico/commit/b55f9d952a4f225aa68a011f7e1417e5e375689e))
* **frontend:** standardize remaining CRUD components to *Drawer convention and clean up legacy files ([390e364](https://github.com/Patricoaa/ERPGrafico/commit/390e3646f1e9c70ed2bfab146b1b4ebdb307a180))
* implement CQS hooks + SkeletonShell for all forms with async deps ([e56b455](https://github.com/Patricoaa/ERPGrafico/commit/e56b455e5101985ae69ae957024848f8755a4521))
* **inventory/api:** remove envelope-discard smell from getProducts/getCategories ([c0be831](https://github.com/Patricoaa/ERPGrafico/commit/c0be8319d0e96ff7ca5ba7aa8f5a4e0f47e0ee13))
* **inventory:** AdjustmentForm — 5 api.* a hooks (incluye cross-feature) ([a2959fa](https://github.com/Patricoaa/ERPGrafico/commit/a2959fa03a623c5a9ba995284255323bf52db90f))
* **inventory:** añadir useProductInsights hook + getProductInsights api ([a424c75](https://github.com/Patricoaa/ERPGrafico/commit/a424c756ec6cc2edea0eee5d0b03bc42a6d1f748))
* **inventory:** AttributeManager — 7 api.* a hooks ([1573bb3](https://github.com/Patricoaa/ERPGrafico/commit/1573bb3ae021ba32cee07fcf9162dfceb464d8bd))
* **inventory:** BulkVariantEditForm(+V2) consumen useUoMs/useProducts ([4b252ac](https://github.com/Patricoaa/ERPGrafico/commit/4b252acea79ce8c5d19b4d6fcf67ec232c22eab0))
* **inventory:** Category FSD — hooks completos + Form/Detail consumen hook ([589007b](https://github.com/Patricoaa/ERPGrafico/commit/589007b1f26a6a773fa839fb78c06575b3887ba0))
* **inventory:** hierarchical PRODUCTS_KEYS + complete useProducts CRUD ([4c8b040](https://github.com/Patricoaa/ERPGrafico/commit/4c8b040b7a53b64899aa40baf572e4cefc3c808a))
* **inventory:** migrar ProductPricingTab + VariantQuickEditForm a hooks ([724fc76](https://github.com/Patricoaa/ERPGrafico/commit/724fc767d7ac15fe9e0d260978370b58fbac63cd))
* **inventory:** PricingRuleList + UoMCategoryList consumen sus hooks ([d7c97a4](https://github.com/Patricoaa/ERPGrafico/commit/d7c97a4a136c2d26ba304904524d1bad867e4bc8))
* **inventory:** ProductDetailClient usa useProduct hook + limpia dead code ([020d365](https://github.com/Patricoaa/ERPGrafico/commit/020d3657c84d36bc82fb1479c66f935cab0d9053))
* **inventory:** ProductForm reads migran a hooks reactivos ([d6c1d5e](https://github.com/Patricoaa/ERPGrafico/commit/d6c1d5ef2d34679722f49e850df1920a4ceb1fb2))
* **inventory:** ProductForm.onSubmit usa saveProduct hook ([9e2e7e6](https://github.com/Patricoaa/ERPGrafico/commit/9e2e7e6ae148bebabe231d2c36f4ee8e5417edd7))
* **inventory:** ProductInsightsModal usa useProductInsights hook ([fd9aca8](https://github.com/Patricoaa/ERPGrafico/commit/fd9aca85f8c4f481a9c91f98a0082c21ba6b27a1))
* **inventory:** ProductVariantsTab migra los 6 api.* a hooks ([6d91673](https://github.com/Patricoaa/ERPGrafico/commit/6d9167347b3a74515d675138ae7289fa23e560b2))
* **inventory:** StockMoveDetailClient usa useStockMove hook ([7a673d9](https://github.com/Patricoaa/ERPGrafico/commit/7a673d971c1ab4e0499f68db86c31a501d9b2c23))
* **inventory:** SubscriptionHistoryModal usa useSubscriptionHistory hook ([12c5c58](https://github.com/Patricoaa/ERPGrafico/commit/12c5c58e14b9b178bb8c64b92da52aeb71c52c68))
* **inventory:** SubscriptionsView — 8 api.* a hooks ([d64da49](https://github.com/Patricoaa/ERPGrafico/commit/d64da4984897f415046d2d5c1642b601dbb5c82e)), closes [#5](https://github.com/Patricoaa/ERPGrafico/issues/5)
* **inventory:** UoMCategory FSD — useUoMs gana saveUoMCategory ([d7f9717](https://github.com/Patricoaa/ERPGrafico/commit/d7f9717b2c1df64f225c441b05e9de6235f432ab))
* **inventory:** Warehouse FSD — hooks completos + Form/Detail consumen hook ([196c038](https://github.com/Patricoaa/ERPGrafico/commit/196c0383f4024bf9adca85a6a09f531d88ecf6f4))
* migrar tablas display-only/picker a DataTable variant embedded ([88ff484](https://github.com/Patricoaa/ERPGrafico/commit/88ff4849d7b8a56510eea72987a3e46a8a33c305))
* optimize skeleton patterns across 28 modules and resolve TaskDetailClient compile errors ([2c7f3f4](https://github.com/Patricoaa/ERPGrafico/commit/2c7f3f4989501971d1a4ea59f59ce1329eabe0b8))
* **pos/hooks:** remove envelope-discard from useProducts.useUoms ([10d60c9](https://github.com/Patricoaa/ERPGrafico/commit/10d60c91f5b975850e302722d871a7f2ee5db270))
* **pos/hooks:** replace envelope-discard with Array.isArray ternary ([b0af74d](https://github.com/Patricoaa/ERPGrafico/commit/b0af74de93f77df45b6c08fa8d80a7fa543c2933))
* **production:** phase 2 audit implementation ([c77ab7d](https://github.com/Patricoaa/ERPGrafico/commit/c77ab7d534af2a1d9365fd3772f750a4f9f68245))
* **production:** remove kanban drag & drop and bulk stage advancement ([67a1a55](https://github.com/Patricoaa/ERPGrafico/commit/67a1a55f17520bd2e77a0ddedeec1f27690ef7ce))
* **production:** split OT wizard into 4 creation steps with Zustand store ([ca931b6](https://github.com/Patricoaa/ERPGrafico/commit/ca931b6f849d58c6ad8921d8c1c37bae5ed2cab8))
* **sales,billing:** SaleNoteModal — 3 api.* a hooks ([64b5aed](https://github.com/Patricoaa/ERPGrafico/commit/64b5aed79b6da91259d1b94c50d66ec6cc438897))
* **sales,billing:** SalesOrdersClientView usa confirmInvoice del hook ([bcddc60](https://github.com/Patricoaa/ERPGrafico/commit/bcddc60154f2a6e0aaa67240a3d17a3d2ef88503)), closes [#5](https://github.com/Patricoaa/ERPGrafico/issues/5)
* **sales,inventory:** DeliveryModal — 3 api.* a hooks ([1a34f7a](https://github.com/Patricoaa/ERPGrafico/commit/1a34f7a134426a032d19f3ffe4bbdb7937705ba2))
* **sales,pos:** POSSessionsView consume hooks de pos ([6aadc39](https://github.com/Patricoaa/ERPGrafico/commit/6aadc390b1598dabecfeff984c6879215ec288ae))
* **sales:** foundation FSD — hierarchical SALES_KEYS + delete orphan DetailClients ([c917a9d](https://github.com/Patricoaa/ERPGrafico/commit/c917a9d6ace09bdec1fb1c4971ae7580e574763e)), closes [#5](https://github.com/Patricoaa/ERPGrafico/issues/5)
* **sales:** PricingRuleForm — 3 api.* a hooks ([ae8af4a](https://github.com/Patricoaa/ERPGrafico/commit/ae8af4a46fa3904243676d6ec6441d039eafa238))
* **sales:** SalesCheckoutWizardContent — 6 api.* a hooks (cross-feature) ([8fdbe4b](https://github.com/Patricoaa/ERPGrafico/commit/8fdbe4bd1da95b4c5b5670f71b1dfa7a2e763642))
* **sales:** Step3_Delivery usa useAllowedUoMs hook ([6775ece](https://github.com/Patricoaa/ERPGrafico/commit/6775ece788d100ebc692fd6674cf7df44ef37a8a))
* **settings/api:** remove envelope-discard from 5 catalog getters ([4be1e7f](https://github.com/Patricoaa/ERPGrafico/commit/4be1e7f9b84039823f0962ab823c52729432af46))
* **tax/hooks:** remove final envelope-discard from useLazyTaxDeclarations ([b59055a](https://github.com/Patricoaa/ERPGrafico/commit/b59055a11a139681704fc77c8e3f531c52eac48e))
* **workflow/hooks:** remove envelope-discard from rules queries ([74032ed](https://github.com/Patricoaa/ERPGrafico/commit/74032ed75cdfcf52f974a113672f3bce838b7044))


### ✨ Features

* **accounting:** add has_posted_items to Account + granular drawer field controls ([1794e6f](https://github.com/Patricoaa/ERPGrafico/commit/1794e6f41e1add6dd237437d5920d7ba024b7f11))
* **accounting:** add origin discriminator, source document tracing, and registry entities ([cdbc967](https://github.com/Patricoaa/ERPGrafico/commit/cdbc967140b38bda9bffe83790c48bfacb355f2b))
* add start_date and estimated_completion_date to auto-created OTs ([0b4f25c](https://github.com/Patricoaa/ERPGrafico/commit/0b4f25cf88375e09dd567528c33585df49071b62))
* adopción de dark /light mode ([844c758](https://github.com/Patricoaa/ERPGrafico/commit/844c7586b8ea07033a7c8e7921c2e015c49515ed))
* ajuste para dev local, mutagenos, ajuste de vistas duplicados ([8b96f5f](https://github.com/Patricoaa/ERPGrafico/commit/8b96f5f934ff82bec5f61f5409c795f6e590bc51))
* **backend:** consolidate DRF pagination + cap max_page_size at 200 ([63f96a3](https://github.com/Patricoaa/ERPGrafico/commit/63f96a31a1a04fc138c77993451a2e9d10c893b7))
* **core:** idempotency infra — IdempotencyRecord model + [@idempotent](https://github.com/idempotent)_endpoint decorator ([8e494be](https://github.com/Patricoaa/ERPGrafico/commit/8e494be0b1cdcc879fc9ffd4cb2cd3eef7ecc1ee))
* **DataTable:** accept rowCount and read it via getRowCount() ([7553cfb](https://github.com/Patricoaa/ERPGrafico/commit/7553cfb22dbc66724c5a8fc4f55c3fc8e5dc8ec6))
* drawer 3 modes ([ab72d91](https://github.com/Patricoaa/ERPGrafico/commit/ab72d911863a419702f3127d423c02e38f6539d5))
* **eslint:** add two pagination-contract enforcement rules ([18d03fe](https://github.com/Patricoaa/ERPGrafico/commit/18d03fee8452e682a191b6bd5bbb0f00d1c4ff5a))
* **finance:** migrate feature to FSD canonical pattern ([5e14b3e](https://github.com/Patricoaa/ERPGrafico/commit/5e14b3e38f64c461168c5dee60a8ef09283a9934)), closes [#5](https://github.com/Patricoaa/ERPGrafico/issues/5) [#4](https://github.com/Patricoaa/ERPGrafico/issues/4)
* **fsd:** migrate tax data layer — last Anti-pattern → Compliant ([ac55227](https://github.com/Patricoaa/ERPGrafico/commit/ac5522773c7148a5f70b0bf7aad6123d93489945))
* **lib:** add canonical Page<T> and toPage() helper ([0199a74](https://github.com/Patricoaa/ERPGrafico/commit/0199a742c94439d68c2fb2b7a6b58eda3394dffd))
* **pos:** migrate feature to FSD canonical pattern ([1bc1aab](https://github.com/Patricoaa/ERPGrafico/commit/1bc1aab00a848f7ca561b9f12687c128fc79a4e8)), closes [#5](https://github.com/Patricoaa/ERPGrafico/issues/5)
* **production:** add celery beat task for overdue work orders (TASK-305) ([5c0df25](https://github.com/Patricoaa/ERPGrafico/commit/5c0df251c59c8f7f1205f0afd09ec5976d8564c0))
* **production:** add duplicate work order action (TASK-302) ([c5c764f](https://github.com/Patricoaa/ERPGrafico/commit/c5c764fdc03fea68b7c89ca40e6087c97126b400))
* **production:** add my tasks filter to work orders list (TASK-303) ([10a7d1d](https://github.com/Patricoaa/ERPGrafico/commit/10a7d1d4ec7541031b1cb4acaf843a188d9a6760))
* **production:** add URL shortcut for manual work order creation (TASK-304) ([38acb06](https://github.com/Patricoaa/ERPGrafico/commit/38acb06371b150f58055d786fdb01a291da6815e))
* **production:** complete Phase 2 — useWorkOrderListActions + ManufacturingSpecsEditor ([64bab67](https://github.com/Patricoaa/ERPGrafico/commit/64bab67b361126a19f66e8fdbcd7ef1e3592adf1))
* **production:** enhance BOM Manager empty state and acknowledge Rectification Impact preview completion (TASK-309, TASK-310) ([a0b4c75](https://github.com/Patricoaa/ERPGrafico/commit/a0b4c758e485f2997f9e46ba0777df6d798748ae))
* **production:** Phase 3 backend — TASK-201/202/207/209 ([9857704](https://github.com/Patricoaa/ERPGrafico/commit/9857704a67f02f0c7cd425e94d235136eb9ea45b))
* **production:** TASK-203 — PDF de OT con WeasyPrint ([de3cf3e](https://github.com/Patricoaa/ERPGrafico/commit/de3cf3e0bec9a70b881cfc8f50d968e170a6ecae))
* **production:** TASK-204 — Endpoint de Métricas de Producción ([d7cd098](https://github.com/Patricoaa/ERPGrafico/commit/d7cd0983aad623147b848b1a51bd3db3a5315839))
* **production:** TASK-205 — Tarjeta de Métricas en Dashboard ([3d3c531](https://github.com/Patricoaa/ERPGrafico/commit/3d3c5315cf49f1845b7d8a42a55d8da952f2549b))
* **production:** TASK-206 — Numeración de OTs con prefijo anual configurable ([d612d20](https://github.com/Patricoaa/ERPGrafico/commit/d612d20a9a6ceacbd1a8f9a5b74f3db19c496a87))
* **production:** TASK-208 — Mostrar costo planificado vs real en Rectificación ([c21f903](https://github.com/Patricoaa/ERPGrafico/commit/c21f9036643a4d32483a26ddf3c037ea55a4fd96))
* **production:** TASK-209 and TASK-210 Outsourced rectification and stage_data versioning ([bfc757c](https://github.com/Patricoaa/ERPGrafico/commit/bfc757c2c4e78c67dc60b515083b369159f8a058))
* **realtime:** entity-bus pilot — WS multiplexado + invalidación cross-tab para sales ([50a2f69](https://github.com/Patricoaa/ERPGrafico/commit/50a2f6934dad82bdc7da2caa7ac73e388e02d697))
* row actions, badges, workbenchpanel ([42ff2b7](https://github.com/Patricoaa/ERPGrafico/commit/42ff2b76b9ddbb4fc649dfd76be088dfa58ba2a3))
* **settings:** migrate settings feature to FSD canonical pattern ([8eb5cfa](https://github.com/Patricoaa/ERPGrafico/commit/8eb5cfac9770cd523521c57c9d12266ae8beb4c4)), closes [#5](https://github.com/Patricoaa/ERPGrafico/issues/5) [#4](https://github.com/Patricoaa/ERPGrafico/issues/4)
* **shared:** add StatCard component, migrate ~48 instances across 14 feature files ([c08f163](https://github.com/Patricoaa/ERPGrafico/commit/c08f163680d5672552aa23f0b0b7d4885afd3056))
* **shared:** data table system — CSS tokens, variant=minimal, animated expand, view helpers ([cb9f453](https://github.com/Patricoaa/ERPGrafico/commit/cb9f453bfd8fb8144dd329c64f8f5c1138d76f4b))
* **shared:** DataTableView wrapper — centraliza view state + card rendering ([6a5bfed](https://github.com/Patricoaa/ERPGrafico/commit/6a5bfed44b0032dba28e6f5edaf15a11b6bef9bc))
* **treasury,inventory:** migrate paginated hooks to Page<T> ([3ad510a](https://github.com/Patricoaa/ERPGrafico/commit/3ad510ad4c6648fddae5e5c6acde4ac41b6960a3))
* **workflow:** implement polymorphic comment synchronization between WorkOrders and SaleOrders (TASK-307) ([4a3fe39](https://github.com/Patricoaa/ERPGrafico/commit/4a3fe3997ce1169c343fa5b5ed1f416708f13cdd))


### 🚀 Maintenance

* complete T-95 decommission — remove orphaned detail code ([795ac94](https://github.com/Patricoaa/ERPGrafico/commit/795ac948c873356f3f7313d6714e4573a7a5a8bb))


### 📚 Documentation

* **20-contracts:** add end-to-end pagination contract ([51deafe](https://github.com/Patricoaa/ERPGrafico/commit/51deafe157fd582f651b83c7449132c63d0b9b20))
* 5 playbooks Tier 2 + aggregator pattern + idempotency fix ([7bdeaa1](https://github.com/Patricoaa/ERPGrafico/commit/7bdeaa13c667e2b4005ecef08f85b6164e1cffba))
* ablandar 40-quality y topología a realidad PYME single-node ([b953a6e](https://github.com/Patricoaa/ERPGrafico/commit/b953a6e6c30692db1cf547ddd6ff3190926c8fdb))
* add 5 new contracts — deletion / realtime / idempotency / export / import ([4059701](https://github.com/Patricoaa/ERPGrafico/commit/405970137c27692da806f416db28488e1548dff7))
* ADR hygiene — normalize frontmatter, resolve duplicate IDs, rebuild index ([869b3a9](https://github.com/Patricoaa/ERPGrafico/commit/869b3a9ef21d23e4f15771449b9054ad646af281))
* **audit:** aclarar bloqueo técnico de la regla ESLint en el plan ([d7f5a2b](https://github.com/Patricoaa/ERPGrafico/commit/d7f5a2b27690a450176983894c953dcc57170393))
* **audit:** close Phase 2 — mark TASK-107/108/109 as completed ([8a91f3f](https://github.com/Patricoaa/ERPGrafico/commit/8a91f3fad59c6e1f7c6d7299c9878b592e06b7e6))
* **audit:** FSD data-layer audit + per-feature refactor plan ([a7c53de](https://github.com/Patricoaa/ERPGrafico/commit/a7c53de9777d42fba92c758e8739747e90c3c101)), closes [#4](https://github.com/Patricoaa/ERPGrafico/issues/4) [#5](https://github.com/Patricoaa/ERPGrafico/issues/5) [#5](https://github.com/Patricoaa/ERPGrafico/issues/5) [#4](https://github.com/Patricoaa/ERPGrafico/issues/4)
* **audit:** inventory ✅ (21+4 → 0) y siguiente cola sales ([79c1d83](https://github.com/Patricoaa/ERPGrafico/commit/79c1d835b4654d33d511183ec8537a0a72553a19)), closes [#5](https://github.com/Patricoaa/ERPGrafico/issues/5) [#4](https://github.com/Patricoaa/ERPGrafico/issues/4) [#5](https://github.com/Patricoaa/ERPGrafico/issues/5) [#4](https://github.com/Patricoaa/ERPGrafico/issues/4) [#5](https://github.com/Patricoaa/ERPGrafico/issues/5) [#4](https://github.com/Patricoaa/ERPGrafico/issues/4) [#5](https://github.com/Patricoaa/ERPGrafico/issues/5)
* **audit:** mark remaining Phase 4 tasks (311 to 317) as completed ([256cd59](https://github.com/Patricoaa/ERPGrafico/commit/256cd596fa24f688cc09ed7997db1dd86a5da99f))
* **audit:** mark TASK-306 as completed ([13d8b82](https://github.com/Patricoaa/ERPGrafico/commit/13d8b82d8796cf9c2fa450e8fa15b5ec83701a8d))
* **audit:** sales ✅ (11+4 → 0). Treasury próximo en cola. ([b84ce61](https://github.com/Patricoaa/ERPGrafico/commit/b84ce61a05e0f1f84a432a1d3614fe31af5480e2)), closes [#5](https://github.com/Patricoaa/ERPGrafico/issues/5) [#4](https://github.com/Patricoaa/ERPGrafico/issues/4) [#5](https://github.com/Patricoaa/ERPGrafico/issues/5) [#4](https://github.com/Patricoaa/ERPGrafico/issues/4)
* **contract:** add StatCard contract + update decision tree ([8a82ce0](https://github.com/Patricoaa/ERPGrafico/commit/8a82ce032d43b987f307d43a06e5d16ae0f6fde0))
* cross-document consistency (invariants, ADR supersession, taxonomy, pagination) ([8ee9eab](https://github.com/Patricoaa/ERPGrafico/commit/8ee9eabeac0351c035f0ce51d0c55e74121f100e))
* document entity-drawer subsystem (ADR-0028) + retire TransactionViewModal ([5541935](https://github.com/Patricoaa/ERPGrafico/commit/554193593547cf4d26833c2b585f2c68d8b50548))
* Marcar TASK-201, 202, 207, 209 como completadas ([e2bbaba](https://github.com/Patricoaa/ERPGrafico/commit/e2bbaba68f791231f0c0bf35c6b2e75cad7973fc))
* reconcile money/id/version conventions with codebase reality ([1b3351a](https://github.com/Patricoaa/ERPGrafico/commit/1b3351a490d468bac8dd9adfb8f9fc52ea6b9d1a))
* Tier 3 — frontmatter universal + consolidación F5 ([af11559](https://github.com/Patricoaa/ERPGrafico/commit/af115594e7a579d5ea845a7665e54eb002562a88))


### 🐛 Bug Fixes

* **accounting:** remove duplicate useJournalEntry definition in useJournalEntries.ts ([c31ccf0](https://github.com/Patricoaa/ERPGrafico/commit/c31ccf0b4c7f716a7ff10e38f242aaa0037b00a9))
* **backend:** fix typo in requirements.txt (concatenated package names) ([5742938](https://github.com/Patricoaa/ERPGrafico/commit/57429388a1bdfa3694d6f41270a942520277d024))
* **contacts:** eliminate last [#4](https://github.com/Patricoaa/ERPGrafico/issues/4) violation — fully compliant ([d354766](https://github.com/Patricoaa/ERPGrafico/commit/d354766d5b14dff58f1bb317018a43ed40a6b3ec)), closes [#5](https://github.com/Patricoaa/ERPGrafico/issues/5)
* **datatable:** resolver fallo de paginación en modo no controlado /tastack/modales ([c715ebf](https://github.com/Patricoaa/ERPGrafico/commit/c715ebfc688a236207e20069faed19e2f2ccc522))
* **dialog:** remove gap-4 from DialogContent base — fixes sidebar border gap in wizard modals ([b5e11db](https://github.com/Patricoaa/ERPGrafico/commit/b5e11db1bb0f3af929ab089b5503f0632afd4fa3))
* **docker:** remove illegal characters in apt-get install causing build failure ([e2b1a13](https://github.com/Patricoaa/ERPGrafico/commit/e2b1a1335bef9007fb744455163b78b967ade5d8))
* **entity-drawers:** pass canonical `id` prop to transaction drawer adapters ([29c6c28](https://github.com/Patricoaa/ERPGrafico/commit/29c6c289f8d30027d653916da11345ee0cfa327e))
* **eslint:** resolve P0 critical invariant violations ([8d73329](https://github.com/Patricoaa/ERPGrafico/commit/8d7332909b8fc0d1b8220cdbbb5beade31f5e907))
* **eslint:** resolve P1 React Compiler and convention violations ([07630ad](https://github.com/Patricoaa/ERPGrafico/commit/07630ad06f45341d99af82310a42df1685c14e85))
* **eslint:** resolve P2 convention violations ([3b1c653](https://github.com/Patricoaa/ERPGrafico/commit/3b1c6538bd8bc30f5f300869b5a2b251abe847cf))
* **frontend:** resolve linting debt and boundary rules ([5e04d1e](https://github.com/Patricoaa/ERPGrafico/commit/5e04d1e4badeca1a8bb16ffa04bf99ebccd58d02))
* **frontend:** resolve ts errors in settings and transaction modal ([7b955b7](https://github.com/Patricoaa/ERPGrafico/commit/7b955b7cdc6bb4d110e20aa875c85d497014edba))
* **frontend:** unify drawer layout and standardize ActivitySidebar usage ([d76e4e5](https://github.com/Patricoaa/ERPGrafico/commit/d76e4e55d65ff9f2f7a6297d7e0a8bb1dfeaec6c))
* **inventory,production:** resolve product form undefined payload, fix hub status imports, enable bulk actions in OT table (TASK-306) ([3404006](https://github.com/Patricoaa/ERPGrafico/commit/340400654c84ba2facfec2f49c9e5da6cca32dfe))
* **inventory:** compute product stock at DB level, not in JS ([8286017](https://github.com/Patricoaa/ERPGrafico/commit/82860177326f2b534ce874a12d2acd2f6284b0ad)), closes [#1](https://github.com/Patricoaa/ERPGrafico/issues/1)
* **inventory:** resolve form re-opening bug and ensure it always opens on the general tab ([278233c](https://github.com/Patricoaa/ERPGrafico/commit/278233c3711a7bb696a30c52605bff7497b594de))
* migrate accounting and hr features to FSD data layer ([1a36567](https://github.com/Patricoaa/ERPGrafico/commit/1a36567a47f25e02cf9714aff3239b941b85209e)), closes [#5](https://github.com/Patricoaa/ERPGrafico/issues/5) [#4](https://github.com/Patricoaa/ERPGrafico/issues/4) [#4](https://github.com/Patricoaa/ERPGrafico/issues/4) [#5](https://github.com/Patricoaa/ERPGrafico/issues/5) [#4](https://github.com/Patricoaa/ERPGrafico/issues/4) [#5](https://github.com/Patricoaa/ERPGrafico/issues/5) [#4](https://github.com/Patricoaa/ERPGrafico/issues/4)
* migrate contacts, users, tax features to FSD data layer ([bc3e99b](https://github.com/Patricoaa/ERPGrafico/commit/bc3e99b0caf60e5e9c4fff80cb7e22441b1a7a3d)), closes [#5](https://github.com/Patricoaa/ERPGrafico/issues/5) [#5](https://github.com/Patricoaa/ERPGrafico/issues/5) [#5](https://github.com/Patricoaa/ERPGrafico/issues/5) [#5](https://github.com/Patricoaa/ERPGrafico/issues/5)
* **ot-wizard:** cleanup ManufacturingConfigStep layout ([615457b](https://github.com/Patricoaa/ERPGrafico/commit/615457bd10e2da2c1b4ad05b2e6a70194f808f46))
* **ot-wizard:** layout, product filtering, and ManufacturingConfigStep refinements ([1b2d57b](https://github.com/Patricoaa/ERPGrafico/commit/1b2d57ba21c10833c772182219e3b0e70acfa3da))
* pagination bug ([4a5eeab](https://github.com/Patricoaa/ERPGrafico/commit/4a5eeabe2ba78f84fb48f2779301bc22fb94b733))
* **production:** add missing onSelectCategory and selectedCategoryId to ProductSelector usage ([47f3b3f](https://github.com/Patricoaa/ERPGrafico/commit/47f3b3f09d23c0aa9b49bc7ffb6e1d5bce1ea7d4))
* **production:** apply CSS Translate transform for smooth Drag and Drop in Kanban (TASK-308) ([e3bcd05](https://github.com/Patricoaa/ERPGrafico/commit/e3bcd05475dcb8a3cfc243fd413856d033992a89))
* **production:** correct import path for productionApi in ManufacturingConfigStep ([b996fd7](https://github.com/Patricoaa/ERPGrafico/commit/b996fd7573a19c49baf481277dcaeca6697c61d6))
* **production:** correct OT folio prefix, add OV asociada column, standardize badge usage in table ([bbe275b](https://github.com/Patricoaa/ERPGrafico/commit/bbe275bbc6dba4eff82a0856aa6cf0cae7195f09))
* **production:** enforce workflow rules in Kanban drag & drop, open Wizard for complex stages ([403af34](https://github.com/Patricoaa/ERPGrafico/commit/403af34e029b6cfce25a83df037898e059d4c960))
* **production:** fix syntax error in Kanban map logic ([095b235](https://github.com/Patricoaa/ERPGrafico/commit/095b2358f8261534a98bb0b0615a3bc17ebbb1e6))
* **production:** make wizard sidebars/footer transparent and fix footer border gaps ([37e7c41](https://github.com/Patricoaa/ERPGrafico/commit/37e7c41a057c00c71f9e4874838fd116474357b9))
* **production:** remove redundant OrderCommentPanel that was hiding the stage view in the wizard ([d7682c0](https://github.com/Patricoaa/ERPGrafico/commit/d7682c091344932454ec3e9af0e9efd17abc4675))
* **production:** useInfiniteQuery data is InfiniteData, not array — access .pages before .flat() ([e324854](https://github.com/Patricoaa/ERPGrafico/commit/e324854ad790b92daada73e1139a510ce7af46aa))
* replace broken @/lib/markLocalMutation import with useRealtime() context ([14855cb](https://github.com/Patricoaa/ERPGrafico/commit/14855cba472c01605f6666346c55c53dba019b9f))
* **users:** remove duplicate import api from '@/lib/api' in usersApi.ts ([1a1b398](https://github.com/Patricoaa/ERPGrafico/commit/1a1b398f6c01bd849a116fc12d42027d63cd0a5b))
* **ux:** staleTime:0 en useSelectedEntity — panel siempre muestra datos frescos ([874fc7b](https://github.com/Patricoaa/ERPGrafico/commit/874fc7bd0613f31aab48fe04a85ac8290247577b))
* **workflow:** add missing updateWorkflowSettings to workflowApi ([2eccd08](https://github.com/Patricoaa/ERPGrafico/commit/2eccd08846d2801684f74eff7e01ce1a3ca5b69f))
* **workflow:** correct showApiError import path — @/lib/api-error → @/lib/errors ([4e02f89](https://github.com/Patricoaa/ERPGrafico/commit/4e02f891e80a1b83ee2c873ec8355d9df7be17a4))
* **workflow:** split import - mutations belong to useWorkflowMutations, not useWorkflowQueries ([3958926](https://github.com/Patricoaa/ERPGrafico/commit/3958926f24152a7ef8c7b54b6c61fa25a89b4ab4))
* **workflow:** TaskInbox imports useUpdateTask from useWorkflowMutations, not useWorkflowQueries ([fc98266](https://github.com/Patricoaa/ERPGrafico/commit/fc982662f7a95e848419f8561ca17b6a1819fbb0))

### [0.1.20](https://github.com/Patricoaa/ERPGrafico/compare/v0.1.19...v0.1.20) (2026-05-13)

### [0.1.19](https://github.com/Patricoaa/ERPGrafico/compare/v0.1.18...v0.1.19) (2026-05-13)


### ✨ Features

* refactor mayor de Datatable ([d62dda0](https://github.com/Patricoaa/ERPGrafico/commit/d62dda0f9d694356f841231a7d79e168364b4c8e))

### [0.1.18](https://github.com/Patricoaa/ERPGrafico/compare/v0.1.17...v0.1.18) (2026-05-11)


### ✨ Features

* Adit & docs ([a67fea1](https://github.com/Patricoaa/ERPGrafico/commit/a67fea17f3dbf1927a300a696e75c2c8a20649d7))
* ajustes backend ([c049030](https://github.com/Patricoaa/ERPGrafico/commit/c04903092a8fc56d779628def3c3e522118e1109))
* estandarizacion de iconos por entidad ([8fd0883](https://github.com/Patricoaa/ERPGrafico/commit/8fd088378771aacc4e57ed046268f437af73349e))
* Phase 1 ([62cd4a3](https://github.com/Patricoaa/ERPGrafico/commit/62cd4a340260285cbb77f160a81f4c9915c66f0e))
* Phase 4 ([9387cb9](https://github.com/Patricoaa/ERPGrafico/commit/9387cb91ec91673705bc3729556ffeadc87cddc3))
* Phase 5 ([cae76cb](https://github.com/Patricoaa/ERPGrafico/commit/cae76cbad4e2a0e539d20737271591b5255605e6))
* Phase 6 pt2 ([b04170d](https://github.com/Patricoaa/ERPGrafico/commit/b04170d091b2b93899b1c46bc5ce20429bdd1a31))
* Phase 8 ([8d83829](https://github.com/Patricoaa/ERPGrafico/commit/8d8382922bba9255b27f41cf171ee74f6b9696d8))
* Phase 9 ([368c29f](https://github.com/Patricoaa/ERPGrafico/commit/368c29f3ac973f5ba003f03839d05ffd56a167c6))

### [0.1.17](https://github.com/Patricoaa/ERPGrafico/compare/v0.1.16...v0.1.17) (2026-05-07)

### ⚙️ Refactors

* **architecture:** document feature flags omission decision and big-bang rollback strategy in ADR-0017.
### [0.1.16](https://github.com/Patricoaa/ERPGrafico/compare/v0.1.15...v0.1.16) (2026-05-07)


### ✨ Features

* ajuste de boton de config pageheader ([00daa06](https://github.com/Patricoaa/ERPGrafico/commit/00daa06a0def557bf2cb95c5a91b8a6463922fe0))
* sugerencias bidereccionales en reconciliación bancaria ([b0dcf77](https://github.com/Patricoaa/ERPGrafico/commit/b0dcf77ef40506ff8c241296478dd1faa2fcdbcc))

### [0.1.15](https://github.com/Patricoaa/ERPGrafico/compare/v0.1.14...v0.1.15) (2026-05-07)


### ✨ Features

* skelleton refactor & reconcliation panel + ([8b8e601](https://github.com/Patricoaa/ERPGrafico/commit/8b8e601a7579b66504b47ed34f9b080cfa4ee781))

### [0.1.14](https://github.com/Patricoaa/ERPGrafico/compare/v0.1.13...v0.1.14) (2026-05-07)


### ✨ Features

* ajuste de asgi ([caf500d](https://github.com/Patricoaa/ERPGrafico/commit/caf500da32a041c3151ee428b58b9159a6e6dcb5))

### [0.1.13](https://github.com/Patricoaa/ERPGrafico/compare/v0.1.12...v0.1.13) (2026-05-07)

### [0.1.12](https://github.com/Patricoaa/ERPGrafico/compare/v0.1.11...v0.1.12) (2026-05-07)


### ✨ Features

* autosave migration and  style guide deprecation ([db6529b](https://github.com/Patricoaa/ERPGrafico/commit/db6529bc7c74146eb6036b65ee8d20a76fc66fb9))

### [0.1.11](https://github.com/Patricoaa/ERPGrafico/compare/v0.1.10...v0.1.11) (2026-05-07)

### [0.1.10](https://github.com/Patricoaa/ERPGrafico/compare/v0.1.9...v0.1.10) (2026-05-07)

### [0.1.9](https://github.com/Patricoaa/ERPGrafico/compare/v0.1.8...v0.1.9) (2026-05-07)

### [0.1.8](https://github.com/Patricoaa/ERPGrafico/compare/v0.1.7...v0.1.8) (2026-05-07)

### [0.1.7](https://github.com/Patricoaa/ERPGrafico/compare/v0.1.6...v0.1.7) (2026-05-07)

### [0.1.6](https://github.com/Patricoaa/ERPGrafico/compare/v0.1.5...v0.1.6) (2026-05-06)


### ⚙️ Refactors

* standardize form layouts using LabeledContainer and LabeledInput components across production, sales, and finance modules ([558dbc8](https://github.com/Patricoaa/ERPGrafico/commit/558dbc8ffbea1c122cd85cd617e165a498c7f42b))

### [0.1.5](https://github.com/Patricoaa/ERPGrafico/compare/v0.1.4...v0.1.5) (2026-05-06)


### 📚 Documentation

* add versioning policy guidelines for pre-1.0.0 development and transition to stable release ([9b71944](https://github.com/Patricoaa/ERPGrafico/commit/9b71944a6998aa1887141ad9a750e47b6b270db0))


### 🚀 Maintenance

* integrate standard-version for automated release management and changelog generation ([1f1063e](https://github.com/Patricoaa/ERPGrafico/commit/1f1063eb83cc2e7751901f3fe8eef4ab9bb9801b))
