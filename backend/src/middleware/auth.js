import { verifyAccessToken } from '../lib/jwt.js';
import { findUserById } from '../data/store.js';

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';

  if (!token) {
    return res.status(401).json({ message: 'No autenticado' });
  }

  try {
    req.user = verifyAccessToken(token);
    next();
  } catch (error) {
    return res.status(401).json({ message: 'Token inválido o expirado' });
  }
}

/** El rol se lee SIEMPRE de la base de datos, nunca solo del token. */
export function requireRole(...roles) {
  return (req, res, next) => {
    const user = req.user ? findUserById(req.user.sub) : null;
    if (!user || !roles.includes(user.role)) {
      return res.status(403).json({ message: 'Acceso denegado' });
    }
    req.currentUser = user;
    next();
  };
}

export const requireAdmin = requireRole('admin');
