import { Router } from 'express';
import User from '../models/User.js';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../lib/jwt.js';
import { requireAuth } from '../middleware/auth.js';
import { env } from '../config/env.js';
import { register, login } from '../controllers/auth.controller.js';

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const router = Router();

/**
 * POST /api/auth/register
 * Registra un nuevo usuario con email y contraseña
 * Body: { username, email, password, role? }
 */
router.post('/register', asyncHandler(register));

/**
 * POST /api/auth/login
 * Inicia sesión y devuelve JWT en cookie httpOnly
 * Body: { email, password }
 */
router.post('/login', asyncHandler(login));

/**
 * POST /api/auth/refresh
 * Renueva el token de acceso usando el refresh token de la cookie
 */
router.post('/refresh', asyncHandler(async (req, res) => {
  const refreshToken = req.cookies.hode_refresh_token;
  
  if (!refreshToken) {
    return res.status(401).json({ message: 'Refresh token requerido.' });
  }

  try {
    const payload = verifyRefreshToken(refreshToken);
    const user = await User.findById(payload.sub);

    if (!user) {
      return res.status(401).json({ message: 'Usuario no encontrado.' });
    }

    const newAccessToken = signAccessToken({
      sub: user._id,
      email: user.email,
      role: user.role,
      name: user.username
    });

    return res.json({ accessToken: newAccessToken });
  } catch (error) {
    res.clearCookie('hode_refresh_token', { path: '/api/auth/refresh' });
    return res.status(401).json({ message: 'Refresh token expirado o inválido.' });
  }
}));

/**
 * POST /api/auth/logout
 * Cierra la sesión eliminando las cookies
 */
router.post('/logout', (req, res) => {
  res.clearCookie('hode_refresh_token', { path: '/api/auth/refresh' });
  return res.status(204).send();
});

/**
 * GET /api/auth/me
 * Obtiene los datos del usuario autenticado
 * Requiere: Authorization header con token JWT
 */
router.get('/me', requireAuth, asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.sub);

  if (!user) {
    return res.status(404).json({ message: 'Usuario no encontrado.' });
  }

  return res.json(user.toJSON());
}));

/**
 * GET /api/auth/profile
 * Alias para /me - obtiene el perfil del usuario autenticado
 */
router.get('/profile', requireAuth, asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.sub);

  if (!user) {
    return res.status(404).json({ message: 'Usuario no encontrado.' });
  }

  return res.json(user.toJSON());
}));

/**
 * PATCH /api/auth/profile
 * Actualiza el perfil del usuario autenticado
 * Body: { username?, email?, role? }
 */
router.patch('/profile', requireAuth, asyncHandler(async (req, res) => {
  const { username, email, role } = req.body || {};
  const updates = {};

  if (username && typeof username === 'string') {
    updates.username = username.trim();
  }

  if (email && typeof email === 'string') {
    updates.email = email.toLowerCase().trim();
  }

  if (role && ['admin', 'worker', 'user'].includes(role)) {
    updates.role = role;
  }

  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ message: 'No hay campos válidos para actualizar.' });
  }

  const user = await User.findByIdAndUpdate(req.user.sub, updates, { new: true });

  if (!user) {
    return res.status(404).json({ message: 'Usuario no encontrado.' });
  }

  return res.json(user.toJSON());
}));

export default router;
