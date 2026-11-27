import { env } from '../config/env.js';

/**
 * Envío de correo mediante la API REST de Resend.
 * Sin RESEND_API_KEY no se envía nada: devuelve { delivered: false } y lo registra.
 * NOTA: esta integración no ha podido probarse contra Resend desde el entorno de desarrollo.
 */
export function mailConfigured() {
  return Boolean(env.resendApiKey);
}

export async function sendMail({ to, subject, text }) {
  if (!mailConfigured()) {
    console.warn(`[mailer] RESEND_API_KEY no configurada: no se envió "${subject}" a ${to}`);
    return { delivered: false, reason: 'not_configured' };
  }
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.resendApiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: env.mailFrom, to: [to], subject, text })
    });
    if (!response.ok) {
      console.error('[mailer] Resend respondió', response.status);
      return { delivered: false, reason: 'provider_error' };
    }
    return { delivered: true };
  } catch (error) {
    console.error('[mailer] Error de red:', error.message);
    return { delivered: false, reason: 'network_error' };
  }
}

export function sendVerificationCode(email, code) {
  return sendMail({
    to: email,
    subject: 'Tu código de verificación de HoDe',
    text: `Tu código de verificación es ${code}. Caduca en 10 minutos.\n\nSi no creaste una cuenta en HoDe, ignora este mensaje.`
  });
}

export function sendResetCode(email, code) {
  return sendMail({
    to: email,
    subject: 'Restablece tu contraseña de HoDe',
    text: `Tu código para restablecer la contraseña es ${code}. Caduca en 10 minutos.\n\nSi no lo solicitaste, ignora este mensaje: tu contraseña no cambiará.`
  });
}
