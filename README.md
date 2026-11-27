# HoDe

Plataforma que conecta clientes con profesionales independientes. Frontend en HTML/CSS/JS sin framework; backend en Node (Express) que también sirve el frontend.

## Ejecutar en local

```bash
cd backend
cp .env.example .env
npm install
npm start          # http://localhost:4000 (modo demostración activo)
```

**Importante:** `index.html` necesita sus carpetas `css/` y `js/` al lado. Descomprime el zip **completo** antes de abrirlo (no lo abras desde dentro del zip). Opciones:
- `npm start` y abrir http://localhost:4000 (recomendado: front y API juntos).
- Live Server (puerto 5500/5501) o doble clic en `index.html`: el frontend apunta solo a `http://localhost:4000`, que debe estar corriendo.

## Desplegar en Render + MongoDB Atlas (gratis)

Guía paso a paso: **`docs/DESPLIEGUE.md`**. El repositorio incluye `render.yaml` (Blueprint).

Variables de entorno **obligatorias**:

| Variable | Para qué |
|---|---|
| `NODE_ENV=production` | Activa cookies seguras y desactiva las funciones simuladas |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Mínimo 32 caracteres cada uno y distintos. Sin ellos el servidor **no arranca** |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Crea el administrador inicial |
| `MONGODB_URI` | Cadena de conexión de **MongoDB Atlas** (plan gratuito). Sin ella los datos se guardan en un archivo y **se pierden** en cada despliegue en Render |
| `RESEND_API_KEY`, `MAIL_FROM` | Envío de códigos de verificación y recuperación. Sin clave no se envía ningún correo |

Con `NODE_ENV=production` los pagos, las suscripciones y el acceso con Google/GitHub responden `501` y la interfaz lo comunica. `DEMO_MODE=true` los activa **simulados** (con banner visible).

## Estructura

```
index.html · manifest.json · sw.js · offline.html
css/        variables.css (tokens) · styles.css (base y botones) · components/*.css
js/         boot.js · script.js · modules/*.js (util, config, api, auth, workers, messages…)
icons/      icon.svg · PNG 192/512 · maskable · apple-touch-icon
backend/    src/{server.js, config, routes, middleware, lib, data/store.js}
docs/       CAMBIOS.md · PENDIENTE.md
```

## Sistema de diseño

Tokens en `css/variables.css` (marca índigo `--brand-*`, neutros fríos `--n-*`, estados, tipografía Plus Jakarta Sans, escala de espaciado de 4 px, radios y sombras discretas, modo oscuro). Los alias antiguos (`--primary-color`, `--text-light`…) apuntan a los tokens nuevos.
