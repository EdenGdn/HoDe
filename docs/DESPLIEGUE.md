# Despliegue: Render (gratis) + MongoDB Atlas (gratis)

## Por qué esta combinación
- **Render gratis** aloja el servidor Node (que también sirve el frontend). Se duerme a los 15 min sin visitas y su disco es efímero.
- **MongoDB Atlas (Free, antes "M0")**: 512 MB, sin límite de tiempo, 100 operaciones/s. Es donde viven los datos.
- La alternativa "Postgres de Render" gratuita **expira a los 30 días**: no sirve para producción.
- Verificado con la documentación oficial de ambos en noviembre de 2026; los límites cambian, revísalos antes de lanzar.

## Antes de empezar
1. Sube el proyecto a tu repositorio de GitHub (carpeta raíz con `render.yaml`, `backend/`, `css/`, `js/`…).
2. Cuentas gratuitas en https://www.mongodb.com/cloud/atlas y https://render.com.

## 1) MongoDB Atlas
1. Crea un cluster **Free** (AWS, región us-east-1 / N. Virginia).
2. *Database Access* → Add New Database User: usuario y contraseña (guárdalas). Permiso: *Read and write to any database*.
3. *Network Access* → Add IP Address → **Allow access from anywhere (0.0.0.0/0)**. Es necesario porque Render gratis no tiene IP fija; la seguridad recae en la contraseña del usuario.
4. *Connect* → *Drivers* → copia la cadena `mongodb+srv://USUARIO:CONTRASEÑA@cluster...mongodb.net/`. Si la contraseña tiene caracteres especiales, codifícalos (`@` → `%40`).

## 2) Render
1. *New* → *Blueprint* → elige tu repositorio (usa `render.yaml`).
2. Rellena las variables marcadas "sync: false":
   - `MONGODB_URI`: la cadena de Atlas.
   - `ADMIN_EMAIL` y `ADMIN_PASSWORD`: tu cuenta de administrador (mín. 8 caracteres).
   - `RESEND_API_KEY` y `MAIL_FROM`: opcional por ahora (sin ellas no se envían códigos por correo).
3. Deploy. Al arrancar, los logs deben decir `Almacenamiento: MongoDB (hode)`.
4. Comprueba `https://TU-APP.onrender.com/health`: debe responder `"storage":"mongo","db":"up"`.

## 3) Primera revisión
- Entra con `ADMIN_EMAIL`. Regístrate como cliente y como profesional con otro correo.
- Sube una foto de perfil y reinicia el servicio (*Manual Deploy → Restart*): datos y sesión deben seguir ahí.

## Migrar datos existentes (opcional)
Si ya tienes un `data.json`:
```bash
cd backend
MONGODB_URI="mongodb+srv://..." DATA_DIR=/ruta/a/la/carpeta/del/data.json npm run migrate:mongo
```
No sobrescribe si Atlas ya tiene datos (usa `--force` para forzarlo).

## Lo que debes saber del plan gratuito
- **Primera visita lenta** tras inactividad (~1 min). Un monitor externo gratuito (p. ej. UptimeRobot, cada 5-10 min a `/health`) lo evita, aunque consume horas gratuitas (750/mes: alcanza para un servicio 24/7).
- **Sin copias de seguridad garantizadas** en Atlas Free: exporta los datos periódicamente (`mongodump`) si importan.
- **Una sola instancia**: el servidor guarda en MongoDB desde memoria. Si algún día escalas a varias instancias, migra el store a consultas asíncronas directas.
- **Correo**: Render bloquea los puertos SMTP; por eso se usa la API de Resend (HTTPS). Para enviar a cualquier destinatario necesitas verificar un dominio en Resend.
- **Dominio propio y HTTPS**: Render lo ofrece gratis en el panel del servicio.
