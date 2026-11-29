# Cambios realizados

## Seguridad (backend)
| Problema encontrado | Corrección |
|---|---|
| El usuario `id === 1` era administrador | Rol leído de la base de datos; admin inicial vía `ADMIN_EMAIL`/`ADMIN_PASSWORD` |
| Contraseña guardada **en texto plano** en `data.json` | Ya no se guarda; al arrancar se elimina de datos antiguos |
| Cualquier usuario podía cambiar el estado de cualquier contratación | Comprobación de propietario y transiciones permitidas por rol |
| Marcar como leídas las notificaciones de otros | Solo el dueño |
| Respuestas a necesidades públicas | Solo autor de la necesidad y quien respondió |
| Código de verificación devuelto en la respuesta; `Math.random` | `crypto.randomInt`, caducidad 10 min, 5 intentos; solo se devuelve en desarrollo |
| `/api/auth/social` entraba sin credenciales | Solo en modo demostración |
| Pagos y suscripciones simulados presentados como reales | `501` en producción; el monto sale de la contratación, no del navegador; sin doble pago |
| Logout no revocaba el token (cookie con otro `path`) | Cookie con `path=/api/auth` |
| Login revelaba si el correo existía | Mensaje y tiempo de respuesta uniformes |
| Se servía toda la raíz del repo (código del backend incluido) | Solo `css/`, `js/`, `icons/`, manifest, sw y offline |
| Sin cabeceras ni límites | helmet + CSP estricta, rate limiting, JSON ≤ 100 kb, secretos obligatorios en producción |
| Recuperar contraseña no enviaba nada | Flujo real con código por correo (requiere `RESEND_API_KEY`) |
| Chat unilateral: el profesional no podía ver ni responder | Bandeja y respuesta del lado profesional (**backend**; UI pendiente) |
| Solicitudes de identidad nunca se aprobaban | Endpoints de revisión para admin; documento enmascarado para el usuario |

## Seguridad (frontend)
- XSS almacenado corregido en tarjetas de profesionales, modal, mensajes y panel de chat (`HodeUtil.esc`).
- Scripts inline eliminados (permite CSP estricta).

## Honestidad del contenido
Eliminados: profesionales ficticios (Bogotá, "127 reseñas"), testimonios inventados, "+120 profesionales", calificación 5.0 por defecto, "Responde en 30 min", "Profesional verificado" por defecto, "Pago seguro · Cifrado SSL", campos de tarjeta que no enviaban nada, enlaces `#` del pie y redes sociales inexistentes.

## Diseño
Nuevo sistema de tokens, paleta sobria, tipografía única, botones con estados consistentes, hero con búsqueda funcional, iconos SVG en landing y navegación, barra de pestañas móvil, sin cursor luminoso, parallax, fondos animados ni gradientes decorativos. Los 27 componentes restantes se re-tematizaron de forma sistemática (≈600 colores y 41 gradientes). Contraste de texto secundario corregido. PWA: iconos PNG/maskable, manifest completo, service worker versionado (red primero) y página offline.

## Segunda pasada de diseño (con capturas reales)
Encabezado sticky que no tapa el banner, hero con búsqueda funcional, tarjetas de profesionales compactas (antes bloques azules gigantes), campana de notificaciones en lugar de panel flotante (solo con sesión), barra de pestañas móvil, modales y paneles sólidos, pestañas del acceso segmentadas, formularios con estilo único, fondos/bordes normalizados a tokens, modo oscuro verificado, emojis sustituidos por iconos SVG o eliminados, botón "Mi panel" con sesión iniciada. Modal de perfil sin datos inventados (tarifa $20/h, respuesta 15 min, 3 años de experiencia).

## Tercera pasada: base de datos, panel y modales
**Base de datos (MongoDB, listo para conectar)**
- Capa de persistencia con dos adaptadores: archivo JSON (desarrollo) y MongoDB (producción), elegidos por `MONGODB_URI`. Las rutas y la lógica no cambiaron.
- Escritura incremental por documento (solo lo que cambió), guardado ~300 ms después de cada petición que modifica datos, guardado de seguridad cada 30 s y vaciado ordenado al cerrar.
- Sesiones persistentes (hash SHA-256 del token, índice TTL): ya no se cierran al "dormir" el servicio de Render.
- Si la base de datos falla al arrancar, el servidor se detiene con un mensaje claro (nunca arranca "en blanco").
- `npm run migrate:mongo` copia un `data.json` existente a MongoDB sin sobrescribir datos.
- `render.yaml` + `docs/DESPLIEGUE.md`.
- Fotos de perfil en el servidor (redimensionadas a 256 px, validadas por tipo y bytes, ≤ 60 KB, servidas con caché por versión); antes solo existían en el navegador del profesional.

**Panel de usuario**
- Pestañas por rol (Resumen, Mis servicios / Mis necesidades, Contrataciones, Suscripción, Analíticas, Administración) con navegación por teclado; los bloques existentes se reubican sin cambiar sus ids.
- El panel de admin ahora reconoce el rol real (antes comprobaba `id === 1` en el navegador).
- Historial de contrataciones se carga también al recargar la página con sesión abierta (antes quedaba vacío) y muestra nombres.

**Modales**
- Pago: monto de solo lectura (lo fija la contratación), métodos sin promesas falsas (se retiraron PayPal y Wise), aviso de modo demo.
- Perfil, soporte, chat y profesional con estilo unificado; escala de capas coherente (los modales quedan por encima de la barra y la campana).

**Funciones que fingían y ahora son reales o se retiraron**
- Soporte: antes mostraba "mensaje enviado" y lo descartaba. Ahora crea un ticket en la base de datos, avisa por correo al admin si hay correo configurado y aparece en Administración → Soporte.
- Chat: se eliminaron las respuestas automáticas falsas del profesional ("está escribiendo…"). Los mensajes se actualizan consultando al servidor cada 8 s.
- Botón "Pagar" del chat oculto cuando los pagos no están disponibles.

## Cuarta pasada: correcciones tras la primera prueba en producción
- **Los mensajes de error de los formularios nunca se veían** (el CSS los ocultaba y el JS no los mostraba). Corregido.
- **Registro de profesional "sin hacer nada":** el servidor rechazaba datos de un paso anterior (p. ej. biografía < 10 caracteres) y el error se pintaba en un paso oculto. Ahora cada paso valida los mínimos del servidor, los campos los indican y, si el servidor rechaza algo, se lleva al usuario al paso correcto.
- **Registro de cliente atascado en "verifica tu correo":** sin correo configurado el código no llega nunca. Ahora, si el servidor no puede enviar correos, el registro entra directo al panel; si puede, se ofrece "Verificar más tarde".
- Contraseña mínima: el formulario decía 6 y el servidor exige 8; ahora ambos 8.
- Se retiraron los 4 campos "Seleccionar archivo" del registro (INE, comprobante, título, cédula): no se enviaban a ningún lado. Se explica que la verificación se hace desde el panel.
- Ejemplos de ciudad colombianos (Bogotá, Medellín) sustituidos por mexicanos.

## Quinta pasada: fallos vistos en producción
- **Mapa bloqueado ("Access blocked" de OpenStreetMap):** la cabecera de seguridad enviaba `Referrer-Policy: no-referrer` y OpenStreetMap exige el `Referer`. Ahora es `strict-origin-when-cross-origin`.
- **Registro "sin hacer nada":** el caso del correo ya registrado pintaba el error en un paso oculto. Ahora vuelve al paso 1 y muestra un aviso arriba del formulario. Todos los errores (incluidos los de red) se muestran en ese aviso.
- Botón en "Procesando…" mientras espera y aviso si el servidor tarda (plan gratuito de Render: hasta ~1 min al despertar).
- Service worker: si una versión antigua sirvió archivos viejos, la página se recarga una sola vez al actualizarse.

## Sexta pasada: bandeja del profesional
- Pestañas **Mensajes** y **Solicitudes** en el panel del profesional, con contadores (mensajes sin leer, solicitudes pendientes).
- Mensajes: lista de conversaciones con clientes, lectura, respuesta, "no leído" y actualización automática cada 8 s. Móvil: lista o conversación; escritorio: dos columnas.
- Solicitudes: el profesional ve quién lo contrató, qué pidió y el monto; puede **aceptar, rechazar o cancelar** (el cliente recibe aviso) y **escribirle al cliente** (nuevo endpoint `POST /api/chats/open-from-hiring`).
- La barra inferior "Mensajes", la acción rápida y las notificaciones llevan al profesional a su bandeja (antes abrían el panel del cliente).
- Prueba de extremo a extremo con navegador real: el cliente recibe de verdad las respuestas y los cambios de estado.

## Pruebas ejecutadas
- 62 comprobaciones de API en producción sobre **MongoDB real (8.3.7)** y 58 en desarrollo (autorización, XSS, pagos, cabeceras, estáticos, fotos, soporte).
- 21 comprobaciones de extremo a extremo de la bandeja del profesional, 9 + 10 del registro (incluye correo repetido, servidor lento y caído).
- 18 comprobaciones de persistencia contra MongoDB: guardado, escritura incremental, reinicio del servidor, supervivencia de sesiones, IDs sin colisión, logout.
- 19 comprobaciones de interfaz en jsdom (dev y producción) sin errores de JS propios.
- CSS: 29 archivos sin errores de sintaxis, imports y variables verificados.
