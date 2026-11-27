# Pendiente y limitaciones

## No verificado (no pude probarlo desde el entorno)
- **Aspecto visual**: revisé la landing, el acceso, el registro, los ajustes, los mensajes, el dashboard y el modo oscuro con un Chromium real (390 px y 1280 px). No revisé todas las pantallas (perfil, pagos, panel de admin, historial, suscripciones, necesidades): heredan los tokens pero conviene que las veas tú. El mapa no se vio (Leaflet bloqueado en mi entorno).
- Integración con Resend (correo): código escrito según su API, sin probar contra el servicio.
- Mapa (Leaflet) y Google Fonts: recursos externos bloqueados en mi entorno.
- Contraste WCAG medido por diseño de tokens, no con herramienta automática.

## Requiere decisión o infraestructura tuya
1. **Pasarela de pago** (Stripe o Mercado Pago, con página alojada del proveedor; nunca recoger tarjeta en HoDe). Hasta entonces: `501` en producción.
2. **MongoDB**: el código está listo y probado contra un MongoDB real local, pero **no contra Atlas** (no tengo acceso desde mi entorno). Sigue `docs/DESPLIEGUE.md`. El servidor mantiene los datos en memoria y los refleja en Mongo: válido para una sola instancia; si escalas a varias, hay que migrar el store a consultas asíncronas directas.
3. **Textos legales** (términos, privacidad, cookies): no los redacté. Son necesarios antes de recoger documentos de identidad. Consulta a un especialista.
4. **Seguro Social HoDe**: solo guarda una solicitud; no hay cobertura. Producto regulado: valídalo antes de ofrecerlo.
5. **Almacenamiento cifrado** de documentos de identidad (hoy solo se guarda el número, enmascarado al usuario).
6. Dominio y remitente verificado para el correo.
7. `zod` 3.x tiene 2 avisos de `npm audit`; se resuelven con zod 4 (cambio mayor, requiere migrar esquemas).

## Desarrollo restante
- UI del profesional: bandeja de chats y contrataciones recibidas (el backend ya existe: `GET /api/chats`, `GET /api/hirings/received`). **Hoy un profesional no puede ver ni responder los mensajes desde la interfaz.**
- Panel de admin: pestaña de revisión de identidad (endpoints listos: `/api/admin/identity`) y botón para cerrar tickets de soporte (endpoint listo: `POST /api/admin/support/:id/close`).
- Reseñas **por profesional** (hoy las reseñas son sobre la plataforma, por eso no se muestran estrellas).
- Rediseño detallado del dashboard (hoy es una cuadrícula de tarjetas heredada), modales de pago/perfil y panel de admin: ya usan los tokens, falta rehacer su estructura.
- Fotos en MongoDB (base64 ≤ 60 KB): suficiente al inicio; con mucho tráfico conviene un almacenamiento de objetos (S3/Cloudinary).
- Verificación de correo como requisito para contratar/publicar (requiere correo configurado).
- Integrar las pruebas de `tests/` en un pipeline de CI.
