# Pruebas manuales ejecutables

- `api-security.mjs`: `BASE=http://localhost:4101 MODE=prod ADMIN_EMAIL=... ADMIN_PASSWORD=... node tests/api-security.mjs` (con el servidor corriendo en ese modo; `MODE=dev` para desarrollo).
- `ui-smoke.mjs`: requiere `npm i jsdom`. `BASE=http://localhost:4110 node tests/ui-smoke.mjs`.
- `css-check.mjs`: requiere `npm i css-tree` y ajustar la ruta `root` al directorio `css/`.

- `backend/tests/mongo-persistence.mjs`: necesita un MongoDB en `127.0.0.1:27117` (o ajusta `URI`). `npm run test:mongo` dentro de `backend/`.
