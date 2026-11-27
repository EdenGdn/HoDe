import { env } from '../config/env.js';

/**
 * Pagos y suscripciones de pago no están conectados a una pasarela real.
 * Hasta que lo estén, solo funcionan en modo demostración (DEMO_MODE=true).
 */
export function requirePaymentsEnabled(_req, res, next) {
  if (!env.demoMode) {
    return res.status(501).json({
      message: 'Los pagos y las suscripciones aún no están disponibles. Estamos conectando la pasarela de pago.'
    });
  }
  next();
}
