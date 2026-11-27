import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import {
  addMessage, findChatById, findWorkerById, findWorkerByUserId, findUserById, getUserSettings,
  listChatsByUser, listChatsByWorker, openChat, createNotification, persistData
} from '../data/store.js';
import { sendMessageSchema } from '../lib/validators.js';

const router = Router();

router.use(requireAuth);

/** Rol del usuario dentro de un chat: 'client' (quien contrata), 'worker' (el profesional) o null. */
function roleInChat(chat, userId) {
  if (chat.userId === userId) return 'client';
  const worker = findWorkerByUserId(userId);
  if (worker && chat.workerId === worker.id) return 'worker';
  return null;
}

function describeChat(chat, role) {
  const worker = findWorkerById(chat.workerId);
  const client = findUserById(chat.userId);
  return {
    id: chat.id,
    workerId: chat.workerId,
    createdAt: chat.createdAt,
    role,
    counterpartName: role === 'client' ? (worker ? worker.name : 'Profesional') : (client ? client.name : 'Cliente'),
    lastMessage: chat.messages[chat.messages.length - 1] || null
  };
}

router.get('/', (req, res) => {
  const asClient = listChatsByUser(req.user.sub).map((chat) => describeChat(chat, 'client'));
  const worker = findWorkerByUserId(req.user.sub);
  const asWorker = worker ? listChatsByWorker(worker.id).map((chat) => describeChat(chat, 'worker')) : [];
  return res.json([...asClient, ...asWorker]);
});

router.post('/open', (req, res) => {
  const workerId = Number(req.body && req.body.workerId);
  if (!workerId) {
    return res.status(400).json({ message: 'workerId es requerido' });
  }

  const worker = findWorkerById(workerId);
  if (!worker) {
    return res.status(404).json({ message: 'Profesional no encontrado' });
  }
  if (worker.userId && worker.userId === req.user.sub) {
    return res.status(400).json({ message: 'No puedes abrir un chat contigo mismo.' });
  }

  const chat = openChat({ userId: req.user.sub, workerId });
  persistData();
  return res.status(201).json(chat);
});

router.get('/:chatId/messages', (req, res) => {
  const chat = findChatById(Number(req.params.chatId));
  if (!chat || !roleInChat(chat, req.user.sub)) {
    return res.status(404).json({ message: 'Chat no encontrado' });
  }
  return res.json(chat.messages);
});

router.post('/:chatId/messages', (req, res) => {
  const chat = findChatById(Number(req.params.chatId));
  const role = chat ? roleInChat(chat, req.user.sub) : null;
  if (!chat || !role) {
    return res.status(404).json({ message: 'Chat no encontrado' });
  }

  const parsed = sendMessageSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Mensaje inválido', issues: parsed.error.issues });
  }

  /* 'user' = cliente, 'worker' = profesional (se conserva el formato que ya usa el frontend). */
  const message = addMessage({ chatId: chat.id, from: role === 'client' ? 'user' : 'worker', content: parsed.data.content });

  /* Avisar a la otra parte, respetando su preferencia de notificaciones de chat. */
  const worker = findWorkerById(chat.workerId);
  const recipientId = role === 'client' ? (worker && worker.userId) : chat.userId;
  if (recipientId) {
    const settings = getUserSettings(recipientId);
    if (!settings || !settings.notifications || settings.notifications.chat !== false) {
      const sender = findUserById(req.user.sub);
      createNotification({ userId: recipientId, type: 'chat', title: 'Nuevo mensaje', body: `${sender ? sender.name : 'Alguien'} te escribió.` });
    }
  }
  persistData();
  return res.status(201).json(message);
});

export default router;
