import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { createSupportTicket, findUserById } from '../data/store.js';
import { sendMail, mailConfigured } from '../lib/mailer.js';
import { env } from '../config/env.js';

const router = Router();

const SUBJECTS = {
  cuenta: 'Problema con mi cuenta', pago: 'Problema con pagos', profesional: 'Problema con un profesional',
  tecnico: 'Error técnico', sugerencia: 'Sugerencia', otro: 'Otro'
};
const schema = z.object({
  subject: z.enum(Object.keys(SUBJECTS)),
  message: z.string().trim().min(10, 'Cuéntanos un poco más (mínimo 10 caracteres).').max(2000)
});

/* Requiere sesión: así el ticket queda ligado a una cuenta y se limita el spam. */
router.post('/', requireAuth, async (req, res) => {
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: parsed.error.issues[0].message });
  }
  const user = findUserById(req.user.sub);
  if (!user) return res.status(404).json({ message: 'Usuario no encontrado' });

  const ticket = createSupportTicket({ userId: user.id, name: user.name, email: user.email, subject: SUBJECTS[parsed.data.subject], message: parsed.data.message });

  /* Aviso al administrador si hay correo configurado (no bloquea la respuesta). */
  if (env.adminEmail && mailConfigured()) {
    sendMail({ to: env.adminEmail, subject: `[HoDe soporte #${ticket.id}] ${ticket.subject}`, text: `De: ${user.name} <${user.email}>\n\n${ticket.message}` }).catch(() => {});
  }
  return res.status(201).json({ id: ticket.id });
});

export default router;
