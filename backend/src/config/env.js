import dotenv from 'dotenv';

dotenv.config();

const isProduction = process.env.NODE_ENV === 'production';
const flag = (name, fallback = false) => {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(raw).toLowerCase());
};
const list = (value) => String(value || '').split(',').map((s) => s.trim()).filter(Boolean);

const DEFAULT_ACCESS = 'access_dev_secret';
const DEFAULT_REFRESH = 'refresh_dev_secret';

export const env = {
  isProduction,
  port: Number(process.env.PORT || 4000),
  /* Orígenes permitidos para CORS (separados por coma). En producción el frontend
     se sirve desde el mismo origen, así que normalmente basta con dejarlo vacío. */
  clientOrigins: list(process.env.CLIENT_ORIGINS || process.env.CLIENT_ORIGIN || 'http://127.0.0.1:5500,http://localhost:5500'),
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || DEFAULT_ACCESS,
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || DEFAULT_REFRESH,
  accessTokenExpiresIn: process.env.ACCESS_TOKEN_EXPIRES_IN || '15m',
  refreshTokenExpiresIn: process.env.REFRESH_TOKEN_EXPIRES_IN || '7d',

  /* Persistencia: en Render monta un disco persistente y apunta DATA_DIR a él. */
  /* MongoDB (Atlas). Si MONGODB_URI está definido, los datos viven ahí; si no, en un archivo JSON local. */
  mongoUri: process.env.MONGODB_URI || '',
  mongoDb: process.env.MONGODB_DB || 'hode',

  dataDir: process.env.DATA_DIR || '',

  /* Administrador inicial (se crea al arrancar si no existe). */
  adminEmail: process.env.ADMIN_EMAIL || '',
  adminPassword: process.env.ADMIN_PASSWORD || '',

  /* Modo demostración: habilita funciones que NO están conectadas a servicios reales
     (pagos, suscripciones, login social). Apagado por defecto en producción. */
  demoMode: flag('DEMO_MODE', !isProduction),
  /* Devuelve códigos de verificación en la respuesta (solo para desarrollo local). */
  exposeVerificationCodes: flag('EXPOSE_VERIFICATION_CODES', !isProduction),
  /* Carga profesionales de ejemplo. */
  seedSampleData: flag('SEED_SAMPLE_DATA', !isProduction),

  /* Correo (Resend). Sin RESEND_API_KEY no se envía ningún correo. */
  resendApiKey: process.env.RESEND_API_KEY || '',
  mailFrom: process.env.MAIL_FROM || 'HoDe <no-reply@hode.app>'
};

if (isProduction) {
  const problems = [];
  if (env.jwtAccessSecret === DEFAULT_ACCESS || env.jwtAccessSecret.length < 32) problems.push('JWT_ACCESS_SECRET (mínimo 32 caracteres)');
  if (env.jwtRefreshSecret === DEFAULT_REFRESH || env.jwtRefreshSecret.length < 32) problems.push('JWT_REFRESH_SECRET (mínimo 32 caracteres)');
  if (problems.length) {
    console.error('Configuración insegura para producción. Define: ' + problems.join(', '));
    process.exit(1);
  }
}
