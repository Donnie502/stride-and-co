# Evidencias SSR — Stride-Co

Capturas del prototipo HTML y de la aplicación en localhost, con datos de demostración. Las comparaciones muestran el prototipo a la izquierda y la implementación a la derecha. Los datos del prototipo son ilustrativos y pueden diferir de los datos reales del entorno local. El código fuente procede de la opción Ver código fuente de Firefox (`view-source:`), no del inspector de elementos.

| ID | Funcionalidad | Comparaciones | Código fuente |
|---|---|---|---|
| F1 | Inicio y cierre de sesión | [Inicio de sesión](F01-login/comparacion-login.png) | [Formulario POST](F01-login/codigo-fuente.png) |
| F2 | Inicio y catálogo | [Inicio](F02-catalogo/comparacion-inicio.png), [catálogo](F02-catalogo/comparacion-catalogo.png), [búsqueda](F02-catalogo/comparacion-filtro-runner.png) | [Productos, precios y paginación](F02-catalogo/codigo-fuente.png) |
| F3 | Detalle de producto | [Detalle](F03-detalle-producto/comparacion-detalle.png) | [Nombre, precio y variante disponible](F03-detalle-producto/codigo-fuente.png) |
| F4 | Bolsa de compras | [Con artículos](F04-carrito/comparacion-carrito.png), [vacía](F04-carrito/comparacion-carrito-vacio.png) | [SKU, cantidad, precio, total y formularios](F04-carrito/codigo-fuente.png) |
| F7 | Dashboard | [Panel](F07-dashboard/comparacion-dashboard.png) | [Estadísticas y pedidos recientes](F07-dashboard/codigo-fuente.png) |
| F8 | Administración de productos | [Listado](F08-productos/comparacion-listado.png), [nuevo](F08-productos/comparacion-nuevo.png), [edición](F08-productos/comparacion-editar.png) | [Productos y acciones](F08-productos/codigo-fuente.png) |
| F11 | Administración de pedidos | [Listado](F11-pedidos/comparacion-listado.png), [detalle](F11-pedidos/comparacion-detalle.png) | [Cliente, artículos, total e historial](F11-pedidos/codigo-fuente.png) |

## Evidencias complementarias

- [F4: carrito móvil en inglés y sin JavaScript](F04-carrito/validacion-movil-en-sin-js.png).
- [F4: carrito vacío en móvil y sin JavaScript](F04-carrito/validacion-vacio-movil-en-sin-js.png).
- [F11: listado móvil sin JavaScript](F11-pedidos/validacion-listado-movil-sin-js.png).
- [F11: historial de estados y notas](F11-pedidos/validacion-historial.png).

## Alcance de las capturas

- Las comparaciones de F8 se tomaron antes de integrar F11; el dashboard y pedidos se actualizaron después del PR #46. Las capturas complementarias corresponden a las pruebas locales previas a la integración definitiva.
- En la comparación de inicio se ven las herramientas del navegador y solo la parte superior de los destacados. La captura de historial no incluye el botón inferior de guardar; puede complementarse posteriormente.
- F1 muestra credenciales explícitamente identificadas como de demostración en el entorno de desarrollo; no se deben incluir credenciales privadas, tokens ni secretos de conexión en el repositorio. Verificar que las cuentas de demostración sean las autorizadas para publicación antes de subir estas imágenes.
- Estas evidencias no acreditan el despliegue en Render ni sustituyen las pruebas E2E. Los datos del carrito y los pedidos pueden variar entre capturas debido a las operaciones de prueba.

## Pruebas automatizadas

[Registro completo de la corrida local del 29 de noviembre de 2026](pruebas-finales-ssr.txt): ESLint sin errores, 681/681 pruebas normales y 113/113 E2E, incluyendo la suite web.
