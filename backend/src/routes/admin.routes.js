import { Router } from 'express';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import {
  getStats, listAllUsers, listAllHirings, listAllPayments, listReviews, db,
  listPendingIdentityValidations, approveIdentityValidation, rejectIdentityValidation,
  createNotification, persistData, findUserById, listSupportTickets, closeSupportTicket
} from '../data/store.js';

const router = Router();

/* Solo usuarios con role === 'admin' en la base de datos (ya no existe el "usuario 1"). */
router.use(requireAuth);
router.use(requireAdmin);

router.get('/stats', (_req, res) => res.json(getStats()));
router.get('/users', (_req, res) => res.json(listAllUsers().map(u => ({ id: u.id, name: u.name, email: u.email, role: u.role, city: u.city, createdAt: u.createdAt }))));
router.get('/hirings', (_req, res) => res.json(listAllHirings()));
router.get('/payments', (_req, res) => res.json(listAllPayments()));
router.get('/reviews', (_req, res) => res.json(listReviews()));
router.get('/workers', (_req, res) => res.json(db.workers));

/* ── Soporte ── */
router.get('/support', (_req, res) => res.json(listSupportTickets().slice(0, 200)));
router.post('/support/:id/close', (req, res) => {
  const t = closeSupportTicket(Number(req.params.id));
  return t ? res.json(t) : res.status(404).json({ message: 'Ticket no encontrado' });
});

/* ── Revisión de identidad ── */
router.get('/identity', (_req, res) => res.json(listPendingIdentityValidations()));

function review(action) {
  return (req, res) => {
    const userId = Number(req.params.userId);
    if (!findUserById(userId)) return res.status(404).json({ message: 'Usuario no encontrado' });
    const result = action === 'approve' ? approveIdentityValidation(userId) : rejectIdentityValidation(userId);
    if (!result) return res.status(404).json({ message: 'No hay una solicitud de verificación para este usuario' });
    createNotification({
      userId,
      type: 'identity',
      title: action === 'approve' ? 'Identidad verificada' : 'Verificación rechazada',
      body: action === 'approve'
        ? 'Tu identidad fue verificada. Ya muestras la insignia de verificado.'
        : 'No pudimos verificar tu identidad. Revisa los datos y envía la solicitud de nuevo.'
    });
    persistData();
    return res.json({ ok: true, status: result.status });
  };
}
router.post('/identity/:userId/approve', review('approve'));
router.post('/identity/:userId/reject', review('reject'));

export default router;
