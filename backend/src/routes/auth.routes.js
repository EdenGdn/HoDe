import { Router } from 'express';
import { comparePassword, hashPassword, DUMMY_HASH } from '../lib/password.js';
import { loginSchema, registerClientSchema, registerProSchema, insuranceSchema } from '../lib/validators.js';
import {
  createUser,
  findUserByEmail,
  findUserById,
  updateUserProfile,
  getUserSettings,
  updateUserSettings,
  setVerificationCode,
  consumeVerificationCode,
  setUserAvatar,
  getUserAvatar,
  rememberRefreshToken,
  refreshTokenOwner,
  forgetRefreshToken,
  forgetUserRefreshTokens,
  generateCode,
  maskDocument,
  markUserVerified,
  createWorkerFromUser,
  findWorkerByUserId,
  createInsuranceRequest,
  getInsuranceByUser,
  submitIdentityValidation,
  getIdentityValidation,
  db
} from '../data/store.js';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../lib/jwt.js';
import { requireAuth } from '../middleware/auth.js';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { sendVerificationCode, sendResetCode, mailConfigured } from '../lib/mailer.js';

const router = Router();


/* Respuesta de registro/reenvío: el código solo viaja en la respuesta en desarrollo. */
async function deliverVerificationCode(email) {
  const code = generateCode();
  setVerificationCode(email, code, 'verify');
  const mail = await sendVerificationCode(email, code);
  return { code, mail };
}

function toPublicUser(user) {
  const workerEntry = user.role === 'pro' ? findWorkerByUserId(user.id) : null;
  return {
    id: user.id,
    role: user.role,
    email: user.email,
    name: user.name,
    phone: user.phone || '',
    city: user.city || '',
    specialty: user.specialty || '',
    need: user.need || '',
    bio: user.bio || '',
    experience: user.experience || 0,
    emailVerified: Boolean(user.emailVerified),
    workerId: workerEntry ? workerEntry.id : null
  };
}

function issueTokens(user) {
  const payload = { sub: user.id, email: user.email, role: user.role, name: user.name };
  const accessToken = signAccessToken(payload);
  const refreshToken = signRefreshToken({ sub: user.id });
  const decoded = jwt.decode(refreshToken);
  rememberRefreshToken(refreshToken, user.id, (decoded && decoded.exp ? decoded.exp * 1000 : Date.now() + 7 * 86400000));
  return { accessToken, refreshToken };
}

function setRefreshCookie(res, token) {
  res.cookie('hode_refresh_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.isProduction,
    /* Debe cubrir /refresh y /logout (antes solo /refresh: el logout nunca revocaba el token). */
    path: '/api/auth',
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
}

router.post('/register/client', async (req, res) => {
  const parsed = registerClientSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Datos inválidos', issues: parsed.error.issues });
  }

  if (findUserByEmail(parsed.data.email)) {
    return res.status(409).json({ message: 'El correo ya está registrado', issues: [{ path: ['email'], message: 'Este correo ya está en uso' }] });
  }

  const { password, ...profile } = parsed.data; /* nunca guardar la contraseña en claro */
  const passwordHash = await hashPassword(password);
  const user = createUser({ role: 'client', ...profile, passwordHash });
  const { accessToken, refreshToken } = issueTokens(user);
  setRefreshCookie(res, refreshToken);
  const { code, mail } = await deliverVerificationCode(parsed.data.email);

  return res.status(201).json({
    accessToken,
    user: toPublicUser(user),
    emailSent: mail.delivered,
    ...(env.exposeVerificationCodes ? { verificationCode: code } : {})
  });
});

router.post('/register/pro', async (req, res) => {
  const parsed = registerProSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Datos inválidos', issues: parsed.error.issues });
  }

  if (findUserByEmail(parsed.data.email)) {
    return res.status(409).json({ message: 'El correo ya está registrado', issues: [{ path: ['email'], message: 'Este correo ya está en uso' }] });
  }

  const { password, ...profile } = parsed.data;
  const passwordHash = await hashPassword(password);
  const user = createUser({ role: 'pro', ...profile, passwordHash });
  createWorkerFromUser(user);
  const { accessToken, refreshToken } = issueTokens(user);
  setRefreshCookie(res, refreshToken);
  const { code, mail } = await deliverVerificationCode(parsed.data.email);

  return res.status(201).json({
    accessToken,
    user: toPublicUser(user),
    emailSent: mail.delivered,
    ...(env.exposeVerificationCodes ? { verificationCode: code } : {})
  });
});

router.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Datos inválidos', issues: parsed.error.issues });
  }

  const user = findUserByEmail(parsed.data.email);
  /* Misma respuesta y mismo coste de cálculo exista o no la cuenta (evita enumerar usuarios). */
  const match = await comparePassword(parsed.data.password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !match) {
    return res.status(401).json({ message: 'Correo o contraseña incorrectos.' });
  }

  const { accessToken, refreshToken } = issueTokens(user);
  setRefreshCookie(res, refreshToken);

  return res.json({
    accessToken,
    user: toPublicUser(user)
  });
});

/* ── Foto de perfil ── */
const AVATAR_MAX_BYTES = 60 * 1024;
const MAGIC = {
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
  'image/webp': (b) => b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP'
};

router.put('/me/avatar', requireAuth, (req, res) => {
  const image = req.body && req.body.image;
  const match = typeof image === 'string' ? image.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/) : null;
  if (!match) return res.status(400).json({ message: 'La imagen debe ser JPG, PNG o WebP.' });
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length > AVATAR_MAX_BYTES) return res.status(413).json({ message: 'La imagen es demasiado pesada (máximo 60 KB tras redimensionar).' });
  if (!MAGIC[match[1]](buffer)) return res.status(400).json({ message: 'El archivo no es una imagen válida.' });
  const version = setUserAvatar(req.user.sub, { mime: match[1], data: match[2] });
  if (version === null) return res.status(404).json({ message: 'Usuario no encontrado' });
  return res.json({ version });
});

router.get('/me/avatar', requireAuth, (req, res) => {
  const avatar = getUserAvatar(req.user.sub);
  return res.json(avatar ? { dataUrl: `data:${avatar.mime};base64,${avatar.data}`, version: avatar.version } : { dataUrl: null, version: 0 });
});

router.delete('/me/avatar', requireAuth, (req, res) => {
  setUserAvatar(req.user.sub, null);
  return res.status(204).send();
});

router.post('/refresh', (req, res) => {
  const token = req.cookies.hode_refresh_token;
  if (!token) {
    return res.status(401).json({ message: 'Refresh token requerido' });
  }

  if (refreshTokenOwner(token) === null) {
    return res.status(401).json({ message: 'Refresh token inválido' });
  }

  try {
    const payload = verifyRefreshToken(token);
    const user = findUserById(payload.sub);
    if (!user) {
      return res.status(401).json({ message: 'Usuario inválido' });
    }

    forgetRefreshToken(token);
    const { accessToken, refreshToken } = issueTokens(user);
    setRefreshCookie(res, refreshToken);
    return res.json({ accessToken });
  } catch (error) {
    forgetRefreshToken(token);
    return res.status(401).json({ message: 'Refresh token expirado o inválido' });
  }
});

router.post('/logout', (req, res) => {
  const token = req.cookies.hode_refresh_token;
  if (token) {
    forgetRefreshToken(token);
  }

  res.clearCookie('hode_refresh_token', { path: '/api/auth' });
  res.clearCookie('hode_refresh_token', { path: '/api/auth/refresh' });
  return res.status(204).send();
});

router.get('/me', requireAuth, (req, res) => {
  const user = findUserById(req.user.sub);
  if (!user) {
    return res.status(404).json({ message: 'Usuario no encontrado' });
  }

  return res.json(toPublicUser(user));
});

router.get('/profile', requireAuth, (req, res) => {
  const user = findUserById(req.user.sub);
  if (!user) {
    return res.status(404).json({ message: 'Usuario no encontrado' });
  }

  return res.json(toPublicUser(user));
});

router.patch('/profile', requireAuth, (req, res) => {
  const payload = req.body || {};
  const profileUpdate = {
    name: typeof payload.name === 'string' ? payload.name.trim() : undefined,
    phone: typeof payload.phone === 'string' ? payload.phone.trim() : undefined,
    city: typeof payload.city === 'string' ? payload.city.trim() : undefined
  };

  if (!profileUpdate.name && !profileUpdate.phone && !profileUpdate.city) {
    return res.status(400).json({ message: 'No hay cambios válidos para actualizar' });
  }

  const updated = updateUserProfile(req.user.sub, profileUpdate);
  if (!updated) {
    return res.status(404).json({ message: 'Usuario no encontrado' });
  }

  return res.json(toPublicUser(updated));
});

router.get('/settings', requireAuth, (req, res) => {
  const settings = getUserSettings(req.user.sub);
  if (!settings) {
    return res.status(404).json({ message: 'Usuario no encontrado' });
  }

  return res.json(settings);
});

router.put('/settings', requireAuth, (req, res) => {
  const payload = req.body || {};
  const allowedTheme = payload.theme === 'dark' || payload.theme === 'light' ? payload.theme : undefined;
  const allowedNotifications = typeof payload.notifications === 'object' && payload.notifications
    ? {
      chat: payload.notifications.chat === undefined ? undefined : Boolean(payload.notifications.chat),
      marketing: payload.notifications.marketing === undefined ? undefined : Boolean(payload.notifications.marketing),
      support: payload.notifications.support === undefined ? undefined : Boolean(payload.notifications.support)
    }
    : {};

  const updated = updateUserSettings(req.user.sub, {
    ...(allowedTheme ? { theme: allowedTheme } : {}),
    notifications: allowedNotifications
  });

  if (!updated) {
    return res.status(404).json({ message: 'Usuario no encontrado' });
  }

  return res.json(updated);
});

/* ── Email verification ── */
router.post('/verify-email', (req, res) => {
  const { email, code } = req.body || {};
  if (!email || !code) {
    return res.status(400).json({ message: 'Correo y código son requeridos.' });
  }

  const result = consumeVerificationCode(String(email), String(code), 'verify');
  if (result === 'locked') return res.status(429).json({ message: 'Demasiados intentos. Solicita un código nuevo.' });
  if (result === 'expired') return res.status(400).json({ message: 'El código caducó. Solicita uno nuevo.' });
  if (result !== 'ok') return res.status(400).json({ message: 'Código incorrecto.' });

  const user = markUserVerified(String(email));
  if (!user) {
    return res.status(404).json({ message: 'Usuario no encontrado.' });
  }

  return res.json({ verified: true, user: toPublicUser(user) });
});

router.post('/resend-code', async (req, res) => {
  const { email } = req.body || {};
  if (!email) {
    return res.status(400).json({ message: 'Correo es requerido.' });
  }

  /* Respuesta idéntica exista o no la cuenta. */
  const user = findUserByEmail(String(email));
  if (!user || user.emailVerified) return res.json({ sent: true });

  const { code, mail } = await deliverVerificationCode(user.email);
  return res.json({ sent: mail.delivered || env.exposeVerificationCodes, ...(env.exposeVerificationCodes ? { code } : {}) });
});

/* ── Recuperación de contraseña (código de 6 dígitos por correo) ── */
router.post('/forgot-password', async (req, res) => {
  const email = String((req.body && req.body.email) || '').trim();
  if (!email.includes('@')) return res.status(400).json({ message: 'Ingresa un correo válido.' });

  if (!mailConfigured() && !env.exposeVerificationCodes) {
    return res.status(503).json({ message: 'El envío de correos aún no está configurado. Contacta a soporte.' });
  }

  const user = findUserByEmail(email);
  let devCode;
  if (user) {
    const code = generateCode();
    setVerificationCode(user.email, code, 'reset');
    await sendResetCode(user.email, code);
    devCode = code;
  }
  /* Misma respuesta exista o no la cuenta. */
  return res.json({ sent: true, ...(env.exposeVerificationCodes && devCode ? { code: devCode } : {}) });
});

router.post('/reset-password', async (req, res) => {
  const { email, code, password } = req.body || {};
  if (!email || !code || typeof password !== 'string') {
    return res.status(400).json({ message: 'Correo, código y nueva contraseña son requeridos.' });
  }
  if (password.length < 8 || password.length > 120) {
    return res.status(400).json({ message: 'La contraseña debe tener entre 8 y 120 caracteres.' });
  }

  const result = consumeVerificationCode(String(email), String(code), 'reset');
  if (result === 'locked') return res.status(429).json({ message: 'Demasiados intentos. Solicita un código nuevo.' });
  if (result === 'expired') return res.status(400).json({ message: 'El código caducó. Solicita uno nuevo.' });
  if (result !== 'ok') return res.status(400).json({ message: 'Código incorrecto.' });

  const user = findUserByEmail(String(email));
  if (!user) return res.status(400).json({ message: 'Código incorrecto.' });

  user.passwordHash = await hashPassword(password);
  user.updatedAt = new Date().toISOString();
  forgetUserRefreshTokens(user.id); /* cierra todas las sesiones abiertas */
  return res.json({ reset: true });
});

/* ── Social login (demo) ── */
router.post('/social', async (req, res) => {
  /* No hay OAuth real: este endpoint crea una cuenta compartida sin credenciales.
     Solo existe en modo demostración. */
  if (!env.demoMode) {
    return res.status(501).json({ message: 'El acceso con Google y GitHub aún no está disponible.' });
  }
  const { provider } = req.body || {};
  if (!['google', 'github'].includes(provider)) {
    return res.status(400).json({ message: 'Proveedor no válido.' });
  }

  const demoEmail = provider + '_demo@hode.app';
  let user = findUserByEmail(demoEmail);

  if (!user) {
    const passwordHash = await hashPassword('social_' + provider + '_demo');
    user = createUser({
      role: 'client',
      name: 'Usuario ' + provider.charAt(0).toUpperCase() + provider.slice(1),
      email: demoEmail,
      phone: '',
      city: '',
      need: 'Hogar',
      passwordHash,
      emailVerified: true,
      socialProvider: provider
    });
  }

  const { accessToken, refreshToken } = issueTokens(user);
  setRefreshCookie(res, refreshToken);

  return res.json({
    accessToken,
    user: toPublicUser(user)
  });
});

/* ── Insurance ── */
router.post('/insurance', requireAuth, (req, res) => {
  const user = findUserById(req.user.sub);
  if (!user || user.role !== 'pro') {
    return res.status(403).json({ message: 'Solo profesionales pueden solicitar seguro.' });
  }
  const existing = getInsuranceByUser(req.user.sub);
  if (existing) {
    return res.status(409).json({ message: 'Ya tienes una solicitud de seguro.', insurance: existing });
  }
  const parsed = insuranceSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Datos inválidos', issues: parsed.error.issues });
  }
  const ins = createInsuranceRequest({ userId: req.user.sub, ...parsed.data });
  return res.status(201).json(ins);
});

router.get('/insurance', requireAuth, (req, res) => {
  const ins = getInsuranceByUser(req.user.sub);
  return res.json(ins || null);
});

/* ── Identity Validation ── */
router.post('/identity', requireAuth, (req, res) => {
  const existing = getIdentityValidation(req.user.sub);
  if (existing && existing.status === 'approved') {
    return res.status(409).json({ message: 'Tu identidad ya ha sido verificada.' });
  }
  const { fullName, documentId, documentType } = req.body || {};
  if (!fullName || !documentId) {
    return res.status(400).json({ message: 'Nombre completo y número de documento son requeridos.' });
  }
  if (String(fullName).length < 2 || String(fullName).length > 100) {
    return res.status(400).json({ message: 'Nombre debe tener entre 2 y 100 caracteres.' });
  }
  if (String(documentId).length < 4 || String(documentId).length > 32) {
    return res.status(400).json({ message: 'Documento debe tener entre 4 y 32 caracteres.' });
  }
  const result = submitIdentityValidation(req.user.sub, {
    fullName: String(fullName).trim(),
    documentId: String(documentId).trim(),
    documentType: String(documentType || 'ine').trim()
  });
  if (!result) return res.status(400).json({ message: 'Error al enviar validación.' });
  return res.status(201).json({ ...result, documentId: maskDocument(result.documentId) });
});

router.get('/identity', requireAuth, (req, res) => {
  const v = getIdentityValidation(req.user.sub);
  return res.json(v || { status: null });
});

export default router;
