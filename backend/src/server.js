import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { env } from './config/env.js';
import authRoutes from './routes/auth.routes.js';
import workerRoutes from './routes/workers.routes.js';
import chatRoutes from './routes/chat.routes.js';
import reviewRoutes from './routes/reviews.routes.js';
import notificationRoutes from './routes/notifications.routes.js';
import hiringRoutes from './routes/hirings.routes.js';
import adminRoutes from './routes/admin.routes.js';
import clientNeedsRoutes from './routes/client-needs.routes.js';
import supportRoutes from './routes/support.routes.js';
import { hashPassword } from './lib/password.js';
import { mailConfigured } from './lib/mailer.js';
import { initStorage, loadPersistedData, startAutoSave, persistData, flushData, closeStorage, storageKind, storagePing, deliverDueNotifications, ensureAdminUser } from './data/store.js';

const app = express();

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const PUBLIC_DIR = join(__dirname, '..', '..');

/* Render (y cualquier proxy) delante: necesario para que rate-limit vea la IP real. */
app.set('trust proxy', 1);
app.disable('x-powered-by');

/* Almacenamiento: MongoDB si hay MONGODB_URI; si no, archivo local. */
try {
  const storage = await initStorage();
  console.log(`Almacenamiento: ${storage.label}`);
  await loadPersistedData();
} catch (error) {
  console.error('No se pudo iniciar el almacenamiento:', error.message);
  process.exit(1); /* nunca arrancar "en blanco" si la base de datos falla */
}
if (env.isProduction && storageKind() === 'file') {
  console.warn('AVISO: producción sin MONGODB_URI. Los datos se guardan en un archivo y se perderán en cada despliegue en hosting con disco efímero.');
}

/* Administrador inicial desde variables de entorno */
if (env.adminEmail && env.adminPassword) {
  ensureAdminUser({ email: env.adminEmail, passwordHash: await hashPassword(env.adminPassword) });
  persistData();
  console.log(`Administrador asegurado: ${env.adminEmail}`);
} else if (env.isProduction) {
  console.warn('ADMIN_EMAIL/ADMIN_PASSWORD no definidos: no habrá ningún administrador.');
}

app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", 'https://unpkg.com'],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://unpkg.com', 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', 'blob:', 'https://unpkg.com', 'https://*.tile.openstreetmap.org'],
      connectSrc: ["'self'"],
      manifestSrc: ["'self'"],
      workerSrc: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"]
    }
  },
  crossOriginEmbedderPolicy: false,
  /* OpenStreetMap bloquea los mosaicos del mapa si no llega la cabecera Referer (helmet envía no-referrer por defecto). */
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' }
}));

/* Mismo origen por defecto; CORS solo para los orígenes configurados. */
app.use(cors({
  origin(origin, callback) {
    callback(null, !origin || env.clientOrigins.includes(origin));
  },
  credentials: true
}));
app.use(cookieParser());
app.use(express.json({ limit: '100kb' }));

/* Tras cada petición que modifica datos, se programa el guardado. */
app.use('/api', (req, res, next) => {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) res.on('finish', persistData);
  next();
});

/* Límites de peticiones */
const apiLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 600, standardHeaders: 'draft-7', legacyHeaders: false, message: { message: 'Demasiadas solicitudes. Intenta de nuevo en unos minutos.' } });
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false, message: { message: 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.' } });
app.use('/api', apiLimiter);
for (const path of ['/login', '/register/client', '/register/pro', '/verify-email', '/resend-code', '/forgot-password', '/reset-password', '/social']) {
  app.use(`/api/auth${path}`, authLimiter);
}

/* Solo se sirven los recursos públicos del frontend (antes se exponía toda la raíz del repo, backend incluido). */
const staticOptions = { dotfiles: 'deny', index: false };
app.use('/css', express.static(join(PUBLIC_DIR, 'css'), staticOptions));
app.use('/js', express.static(join(PUBLIC_DIR, 'js'), staticOptions));
app.use('/icons', express.static(join(PUBLIC_DIR, 'icons'), staticOptions));
for (const file of ['manifest.json', 'sw.js', 'offline.html']) {
  app.get(`/${file}`, (_req, res) => {
    if (file === 'sw.js') res.set('Cache-Control', 'no-cache');
    res.sendFile(join(PUBLIC_DIR, file));
  });
}

app.get('/health', async (_req, res) => {
  const dbUp = await storagePing();
  res.json({ status: 'ok', service: 'hode-backend', storage: storageKind(), db: dbUp ? 'up' : 'down', demoMode: env.demoMode });
});

/* Configuración pública que el frontend necesita para no prometer lo que no existe. */
app.get('/api/config', (_req, res) => {
  res.json({ demoMode: env.demoMode, paymentsEnabled: env.demoMode, socialLoginEnabled: env.demoMode, emailEnabled: mailConfigured() || env.exposeVerificationCodes });
});

app.use('/api/auth', authRoutes);
app.use('/api/workers', workerRoutes);
app.use('/api/chats', chatRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/hirings', hiringRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/client-needs', clientNeedsRoutes);
app.use('/api/support', rateLimit({ windowMs: 60 * 60 * 1000, limit: 8, standardHeaders: 'draft-7', legacyHeaders: false, message: { message: 'Has enviado muchos mensajes. Inténtalo más tarde.' } }), supportRoutes);

app.get('*', (req, res) => {
  if (req.path.startsWith('/api')) {
    return res.status(404).json({ message: 'No se encontró el recurso' });
  }
  return res.sendFile(join(PUBLIC_DIR, 'index.html'));
});

app.use((err, _req, res, _next) => {
  console.error(err);
  /* No filtrar detalles internos al cliente. */
  res.status(500).json({ message: 'Error interno' });
});

app.listen(env.port, () => {
  console.log(`HoDe backend running on http://localhost:${env.port} (demoMode=${env.demoMode})`);
  startAutoSave();
  /* Process notification queue every 10 seconds */
  setInterval(deliverDueNotifications, 10000);
});

/* Save data on shutdown */
async function shutdown() {
  try { await flushData(); await closeStorage(); } catch (e) { console.error('Error al cerrar:', e.message); }
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
