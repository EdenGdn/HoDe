import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { requirePaymentsEnabled } from '../lib/features.js';
import { env } from '../config/env.js';
import {
  createHiring, listHiringsByUser, updateHiringStatus, findHiringById, findUserById, findWorkerByUserId,
  createPayment, listPaymentsByUser, createNotification, findWorkerById, persistData, db
} from '../data/store.js';

const router = Router();
router.use(requireAuth);

const hiringSchema = z.object({
  workerId: z.number().int().positive(),
  description: z.string().min(1).max(500),
  amount: z.number().positive().max(10000000)
});

const paymentSchema = z.object({
  hiringId: z.number().int().positive(),
  method: z.enum(['paypal', 'stripe', 'mercadopago', 'wise', 'bank_transfer']),
  amount: z.number().positive().optional() /* se ignora: el monto sale de la contratación */
});

/* Añade nombres legibles para la interfaz. */
function withNames(hiring) {
  const worker = findWorkerById(hiring.workerId);
  const client = findUserById(hiring.userId);
  return { ...hiring, workerName: worker ? worker.name : null, clientName: client ? client.name : null };
}

// List hirings (como cliente)
router.get('/', (req, res) => res.json(listHiringsByUser(req.user.sub).map(withNames)));

// Contrataciones recibidas (como profesional)
router.get('/received', (req, res) => {
  const worker = findWorkerByUserId(req.user.sub);
  if (!worker) return res.json([]);
  return res.json(db.hirings.filter((h) => h.workerId === worker.id).slice().reverse().map(withNames));
});

// Create hiring
router.post('/', (req, res) => {
  const parsed = hiringSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Datos inválidos', issues: parsed.error.issues });

  const user = findUserById(req.user.sub);
  if (!user || user.role !== 'client') return res.status(403).json({ message: 'Solo los clientes pueden contratar servicios.' });

  const worker = findWorkerById(parsed.data.workerId);
  if (!worker) return res.status(404).json({ message: 'Profesional no encontrado' });
  if (worker.userId && worker.userId === user.id) return res.status(400).json({ message: 'No puedes contratarte a ti mismo.' });

  const h = createHiring({ userId: req.user.sub, ...parsed.data });
  createNotification({ userId: req.user.sub, type: 'hiring', title: 'Contratación creada', body: `Has contratado a ${worker.name}` });
  if (worker.userId) {
    createNotification({ userId: worker.userId, type: 'hiring', title: 'Nueva solicitud de contratación', body: `${user.name} quiere contratarte.` });
  }
  persistData();
  return res.status(201).json(h);
});

// Update status
/* Quién puede cambiar a qué estado (antes cualquier usuario podía cambiar cualquier contratación). */
const CLIENT_TRANSITIONS = { pending: ['cancelled'], active: ['completed', 'cancelled'] };
const WORKER_TRANSITIONS = { pending: ['active', 'cancelled'], active: ['cancelled'] };

router.patch('/:id/status', (req, res) => {
  const status = req.body && req.body.status;
  if (!['active', 'completed', 'cancelled'].includes(status)) return res.status(400).json({ message: 'Estado inválido' });

  const hiring = findHiringById(Number(req.params.id));
  if (!hiring) return res.status(404).json({ message: 'Contratación no encontrada' });

  const worker = findWorkerById(hiring.workerId);
  const isClient = hiring.userId === req.user.sub;
  const isWorker = Boolean(worker && worker.userId && worker.userId === req.user.sub);
  if (!isClient && !isWorker) return res.status(404).json({ message: 'Contratación no encontrada' });

  const allowed = (isClient ? CLIENT_TRANSITIONS : WORKER_TRANSITIONS)[hiring.status] || [];
  if (!allowed.includes(status)) return res.status(409).json({ message: 'Ese cambio de estado no está permitido.' });

  const h = updateHiringStatus(hiring.id, status);
  const otherUserId = isClient ? (worker && worker.userId) : hiring.userId;
  if (otherUserId) createNotification({ userId: otherUserId, type: 'hiring', title: 'Contratación actualizada', body: `Estado: ${status}` });
  persistData();
  return res.json(h);
});

// List payments
router.get('/payments', (req, res) => res.json(listPaymentsByUser(req.user.sub)));

// Create payment (solo modo demostración hasta conectar una pasarela real)
router.post('/payments', requirePaymentsEnabled, (req, res) => {
  const parsed = paymentSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Datos inválidos', issues: parsed.error.issues });

  const hiring = findHiringById(parsed.data.hiringId);
  if (!hiring || hiring.userId !== req.user.sub) return res.status(404).json({ message: 'Contratación no encontrada' });
  if (!['pending', 'active'].includes(hiring.status)) return res.status(409).json({ message: 'Esta contratación ya no admite pagos.' });
  if (db.payments.some((x) => x.hiringId === hiring.id)) return res.status(409).json({ message: 'Esta contratación ya tiene un pago registrado.' });

  /* El monto lo fija la contratación, no el navegador. */
  const amount = hiring.amount;
  const worker = findWorkerById(hiring.workerId);
  const p = createPayment({ hiringId: hiring.id, userId: req.user.sub, method: parsed.data.method, amount, demo: env.demoMode });
  updateHiringStatus(hiring.id, 'completed');
  createNotification({ userId: req.user.sub, type: 'payment', title: 'Pago de demostración registrado', body: `Pago simulado de $${amount.toLocaleString('es-MX')} MXN. No se cobró nada.` });
  if (worker && worker.userId) {
    createNotification({ userId: worker.userId, type: 'payment', title: 'Pago de demostración', body: `Se registró un pago simulado de $${amount.toLocaleString('es-MX')} MXN.` });
  }
  persistData();
  return res.status(201).json(p);
});

export default router;
