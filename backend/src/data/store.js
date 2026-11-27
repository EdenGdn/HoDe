import { randomInt, createHash } from 'crypto';
import { createPersistence } from './persistence/index.js';
import { env } from '../config/env.js';

const now = () => new Date().toISOString();

/* Profesionales de EJEMPLO (no son personas reales). Solo se cargan si SEED_SAMPLE_DATA=true. */
const SAMPLE_WORKERS = [
  { id: 1, name: 'María González', specialty: 'Desarrolladora Web', city: 'Ciudad de México', tags: ['Web', 'E-commerce', 'SEO'], rating: 4.9, lat: 19.4326, lng: -99.1332, bio: 'Desarrollo sitios y tiendas online con foco en rendimiento.', experience: 5, verified: false, sample: true },
  { id: 2, name: 'Carlos Rodríguez', specialty: 'Electricista', city: 'Guadalajara', tags: ['Hogar', 'Comercial', 'Urgencias'], rating: 4.8, lat: 20.6597, lng: -103.3496, bio: 'Especialista en instalaciones residenciales y comerciales.', experience: 8, verified: false, sample: true },
  { id: 3, name: 'Ana López', specialty: 'Diseñadora Gráfica', city: 'Monterrey', tags: ['Branding', 'Social Media', 'UI'], rating: 4.9, lat: 25.6866, lng: -100.3161, bio: 'Diseño identidad visual y piezas de alto impacto.', experience: 6, verified: false, sample: true },
  { id: 4, name: 'Santiago Herrera', specialty: 'Plomero', city: 'San Luis Potosí', tags: ['Hogar', 'Urgencias', 'Mantenimiento'], rating: 4.7, lat: 22.1565, lng: -100.9855, bio: 'Atiendo fugas, instalaciones y mantenimiento preventivo.', experience: 10, verified: false, sample: true },
  { id: 5, name: 'Paula Ríos', specialty: 'Marketing Digital', city: 'Puebla', tags: ['Ads', 'SEO', 'Contenido'], rating: 4.8, lat: 19.0414, lng: -98.2063, bio: 'Creo estrategias para captar clientes con campañas medibles.', experience: 4, verified: false, sample: true },
  { id: 6, name: 'Diego Cárdenas', specialty: 'Técnico de Aire Acondicionado', city: 'Querétaro', tags: ['Mantenimiento', 'Comercial', 'Instalación'], rating: 4.8, lat: 20.5888, lng: -100.3899, bio: 'Instalación y mantenimiento de equipos residenciales.', experience: 7, verified: false, sample: true }
];

export const db = {
  users: [],
  refreshTokens: new Map(), /* hash(token) -> { userId, expiresAt } */
  verificationCodes: new Map(),
  reviews: [],
  notifications: [],
  hirings: [],
  payments: [],
  notificationQueue: [],
  workerAnalytics: {},
  needResponses: [],
  workers: [],
  chats: [],
  services: [],
  insuranceRequests: [],
  supportTickets: [],
  clientNeeds: []
};

if (env.seedSampleData) SAMPLE_WORKERS.forEach((w) => db.workers.push({ ...w }));

let userSeq = 1;
let supportSeq = 1;
let chatSeq = 1;
let messageSeq = 1;
let reviewSeq = 1;
let notificationSeq = 1;
let hiringSeq = 1;
let paymentSeq = 1;
let workerSeq = 7;
let serviceSeq = 1;
let clientNeedSeq = 1;
let needResponseSeq = 1;

export function createUser(payload) {
  const user = {
    id: userSeq++,
    createdAt: now(),
    settings: {
      theme: 'light',
      notifications: {
        chat: true,
        marketing: false,
        support: true
      }
    },
    ...payload
  };
  db.users.push(user);
  return user;
}

export function findUserByEmail(email) {
  return db.users.find((user) => user.email.toLowerCase() === email.toLowerCase()) || null;
}

const CODE_TTL_MS = 10 * 60 * 1000;
const CODE_MAX_ATTEMPTS = 5;

/** Código de 6 dígitos criptográficamente seguro. */
export function generateCode() {
  return String(randomInt(100000, 1000000));
}

export function setVerificationCode(email, code, purpose = 'verify') {
  db.verificationCodes.set(`${purpose}:${email.toLowerCase()}`, { code, attempts: 0, expiresAt: Date.now() + CODE_TTL_MS });
}

/** Devuelve 'ok' | 'invalid' | 'expired' | 'locked'. Un código correcto se consume. */
export function consumeVerificationCode(email, code, purpose = 'verify') {
  const key = `${purpose}:${email.toLowerCase()}`;
  const stored = db.verificationCodes.get(key);
  if (!stored) return 'invalid';
  if (Date.now() > stored.expiresAt) { db.verificationCodes.delete(key); return 'expired'; }
  if (stored.attempts >= CODE_MAX_ATTEMPTS) return 'locked';
  if (stored.code !== String(code)) { stored.attempts += 1; return 'invalid'; }
  db.verificationCodes.delete(key);
  return 'ok';
}

export function markUserVerified(email) {
  const user = findUserByEmail(email);
  if (!user) return null;
  user.emailVerified = true;
  return user;
}

export function findUserById(id) {
  return db.users.find((user) => user.id === id) || null;
}

export function updateUserProfile(userId, payload) {
  const user = findUserById(userId);
  if (!user) {
    return null;
  }

  const next = {
    ...user,
    ...payload,
    updatedAt: now()
  };

  const index = db.users.findIndex((item) => item.id === userId);
  db.users[index] = next;
  return next;
}

export function getUserSettings(userId) {
  const user = findUserById(userId);
  if (!user) {
    return null;
  }

  return user.settings || {
    theme: 'light',
    notifications: {
      chat: true,
      marketing: false,
      support: true
    }
  };
}

export function updateUserSettings(userId, payload) {
  const user = findUserById(userId);
  if (!user) {
    return null;
  }

  const currentSettings = getUserSettings(userId);
  const merged = {
    ...currentSettings,
    ...payload,
    notifications: {
      ...currentSettings.notifications,
      ...(payload.notifications || {})
    }
  };

  const next = {
    ...user,
    settings: merged,
    updatedAt: now()
  };

  const index = db.users.findIndex((item) => item.id === userId);
  db.users[index] = next;
  return merged;
}

export function listWorkers({ search = '', tag = '' }) {
  const q = search.trim().toLowerCase();
  return db.workers.filter((worker) => {
    const searchable = `${worker.name} ${worker.specialty} ${worker.city} ${worker.tags.join(' ')}`.toLowerCase();
    const bySearch = q ? searchable.includes(q) : true;
    const byTag = tag ? worker.tags.includes(tag) : true;
    return bySearch && byTag;
  });
}

export function findWorkerById(id) {
  return db.workers.find((worker) => worker.id === id) || null;
}

export function openChat({ userId, workerId }) {
  const existing = db.chats.find((chat) => chat.userId === userId && chat.workerId === workerId);
  if (existing) {
    return existing;
  }

  const chat = {
    id: chatSeq++,
    userId,
    workerId,
    createdAt: now(),
    messages: [
      {
        id: messageSeq++,
        from: 'system',
        content: 'Conversación iniciada. El profesional verá tu mensaje y podrá responderte aquí.',
        createdAt: now()
      }
    ]
  };

  db.chats.push(chat);
  return chat;
}

export function listChatsByUser(userId) {
  return db.chats.filter((chat) => chat.userId === userId);
}

export function listChatsByWorker(workerId) {
  return db.chats.filter((chat) => chat.workerId === workerId);
}

export function findChatById(chatId) {
  return db.chats.find((chat) => chat.id === chatId) || null;
}

export function addMessage({ chatId, from, content }) {
  const chat = findChatById(chatId);
  if (!chat) {
    return null;
  }

  const msg = {
    id: messageSeq++,
    from,
    content,
    createdAt: now()
  };

  chat.messages.push(msg);
  return msg;
}

/* ── Reviews / Testimonials ── */
export function createReview({ userId, userName, userRole, text, rating }) {
  const review = {
    id: reviewSeq++,
    userId,
    userName,
    userRole,
    text,
    rating: Math.min(5, Math.max(1, Number(rating) || 5)),
    createdAt: now()
  };
  db.reviews.push(review);
  return review;
}

export function listReviews() {
  return db.reviews.slice().reverse();
}

export function deleteReview(reviewId, userId) {
  const idx = db.reviews.findIndex((r) => r.id === reviewId && r.userId === userId);
  if (idx === -1) return false;
  db.reviews.splice(idx, 1);
  return true;
}

/* ── Notifications ── */
export function createNotification({ userId, type, title, body }) {
  const n = { id: notificationSeq++, userId, type: type || 'info', title, body, read: false, createdAt: now() };
  db.notifications.push(n);
  return n;
}

export function listNotifications(userId) {
  return db.notifications.filter((n) => n.userId === userId).reverse();
}

export function markNotificationRead(id, userId) {
  const n = db.notifications.find((x) => x.id === id && x.userId === userId);
  if (n) n.read = true;
  return n;
}

export function markAllNotificationsRead(userId) {
  db.notifications.filter((n) => n.userId === userId).forEach((n) => { n.read = true; });
}

/* ── Hirings ── */
export function createHiring({ userId, workerId, description, amount }) {
  const h = { id: hiringSeq++, userId, workerId, description, amount, status: 'pending', createdAt: now() };
  db.hirings.push(h);
  return h;
}

export function listHiringsByUser(userId) {
  return db.hirings.filter((h) => h.userId === userId).reverse();
}

export function updateHiringStatus(id, status) {
  const h = db.hirings.find((x) => x.id === id);
  if (h) { h.status = status; h.updatedAt = now(); }
  return h;
}

export function findHiringById(id) {
  return db.hirings.find((x) => x.id === id) || null;
}

/* ── Payments ── */
export function createPayment({ hiringId, userId, method, amount, demo = false }) {
  /* demo=true significa que NO pasó por ninguna pasarela real. */
  const p = { id: paymentSeq++, hiringId, userId, method, amount, status: demo ? 'demo' : 'completed', demo, createdAt: now() };
  db.payments.push(p);
  return p;
}

export function listPaymentsByUser(userId) {
  return db.payments.filter((p) => p.userId === userId).reverse();
}

/* ── Workers from pro registration ── */
export function createWorkerFromUser(user) {
  const worker = {
    id: workerSeq++,
    userId: user.id,
    name: user.name,
    specialty: user.specialty || '',
    city: user.city || '',
    tags: user.specialty ? [user.specialty] : [],
    rating: 5.0,
    lat: 0,
    lng: 0,
    bio: user.bio || '',
    experience: user.experience || 0,
    verified: false,
    avatar: '',
    createdAt: now()
  };
  db.workers.push(worker);
  return worker;
}

export function findWorkerByUserId(userId) {
  return db.workers.find((w) => w.userId === userId) || null;
}

/* Foto de perfil: se guarda en el usuario (base64 ≤ 60 KB); el profesional solo expone su versión. */
/* ── Soporte ── */
export function createSupportTicket({ userId, name, email, subject, message }) {
  const ticket = { id: supportSeq++, userId, name, email, subject, message, status: 'open', createdAt: now() };
  db.supportTickets.push(ticket);
  return ticket;
}
export function listSupportTickets() { return db.supportTickets.slice().reverse(); }
export function closeSupportTicket(id) {
  const t = db.supportTickets.find((x) => x.id === id);
  if (t) { t.status = 'closed'; t.closedAt = now(); }
  return t || null;
}

export function setUserAvatar(userId, avatar) {
  const user = findUserById(userId);
  if (!user) return null;
  const version = avatar ? Date.now() : 0;
  user.avatar = avatar ? { mime: avatar.mime, data: avatar.data, version } : null;
  const worker = findWorkerByUserId(userId);
  if (worker) worker.avatarVersion = version;
  return version;
}
export function getUserAvatar(userId) {
  const user = findUserById(userId);
  return user && user.avatar ? user.avatar : null;
}

export function updateWorkerAvatar(workerId, avatar) {
  const w = db.workers.find((x) => x.id === workerId);
  if (w) w.avatar = avatar;
  return w;
}

/* ── Services (publicaciones) ── */
export function createService({ workerId, title, description, category, price }) {
  const s = { id: serviceSeq++, workerId, title, description, category, price, createdAt: now() };
  db.services.push(s);
  return s;
}

export function listServicesByWorker(workerId) {
  return db.services.filter((s) => s.workerId === workerId);
}

export function countServicesByWorker(workerId) {
  return db.services.filter((s) => s.workerId === workerId).length;
}

export function hasDuplicateService(workerId, title, category) {
  const t = title.trim().toLowerCase();
  const c = category.trim().toLowerCase();
  return db.services.some((s) => s.workerId === workerId && s.title.trim().toLowerCase() === t && s.category.trim().toLowerCase() === c);
}

export function deleteService(serviceId, workerId) {
  const idx = db.services.findIndex((s) => s.id === serviceId && s.workerId === workerId);
  if (idx === -1) return false;
  db.services.splice(idx, 1);
  return true;
}

/* ── Insurance requests ── */
export function createInsuranceRequest({ userId, fullName, documentId, birthDate, phone, plan }) {
  const req = { id: db.insuranceRequests.length + 1, userId, fullName, documentId, birthDate, phone, plan, status: 'pending', createdAt: now() };
  db.insuranceRequests.push(req);
  return req;
}

export function getInsuranceByUser(userId) {
  return db.insuranceRequests.find((r) => r.userId === userId) || null;
}

/* ── Client Needs (publicaciones de clientes) ── */
export function createClientNeed({ userId, userName, city, title, description, category, budget }) {
  const need = { id: clientNeedSeq++, userId, userName, city, title, description, category, budget, status: 'open', createdAt: now() };
  db.clientNeeds.push(need);
  return need;
}

export function listClientNeeds({ search = '', category = '' } = {}) {
  const q = search.trim().toLowerCase();
  return db.clientNeeds.filter((n) => {
    if (n.status !== 'open') return false;
    const text = `${n.title} ${n.description} ${n.category} ${n.city} ${n.userName}`.toLowerCase();
    const bySearch = q ? text.includes(q) : true;
    const byCategory = category ? n.category.toLowerCase() === category.toLowerCase() : true;
    return bySearch && byCategory;
  }).reverse();
}

export function listClientNeedsByUser(userId) {
  return db.clientNeeds.filter((n) => n.userId === userId).reverse();
}

export function deleteClientNeed(needId, userId) {
  const idx = db.clientNeeds.findIndex((n) => n.id === needId && n.userId === userId);
  if (idx === -1) return false;
  db.clientNeeds.splice(idx, 1);
  return true;
}

export function countClientNeedsByUser(userId) {
  return db.clientNeeds.filter((n) => n.userId === userId).length;
}

/* ── Subscriptions ── */
const SUBSCRIPTION_TIERS = {
  plus: { name: 'HoDe Plus', extraSlots: 7, carousel: true, seal: 'plus', priorityNotif: false, highlightPhotos: false, analytics: false, price: 149 },
  pro: { name: 'HoDe Pro', extraSlots: 7, carousel: true, seal: 'pro', priorityNotif: true, highlightPhotos: false, analytics: false, price: 299 },
  master: { name: 'HoDe Master', extraSlots: 7, carousel: true, seal: 'master', priorityNotif: true, highlightPhotos: true, analytics: true, price: 549 }
};

export function getSubscriptionTiers() {
  return SUBSCRIPTION_TIERS;
}

export function subscribeWorker(workerId, tier) {
  if (!SUBSCRIPTION_TIERS[tier]) return null;
  const worker = findWorkerById(workerId);
  if (!worker) return null;
  worker.subscription = { tier, subscribedAt: now() };
  return { ...SUBSCRIPTION_TIERS[tier], tier };
}

export function cancelWorkerSubscription(workerId) {
  const worker = findWorkerById(workerId);
  if (!worker || !worker.subscription) return false;
  worker.subscription = null;
  return true;
}

export function getWorkerSubscription(workerId) {
  const worker = findWorkerById(workerId);
  if (!worker || !worker.subscription) return null;
  const tier = worker.subscription.tier;
  return { tier, ...SUBSCRIPTION_TIERS[tier], subscribedAt: worker.subscription.subscribedAt };
}

export function getMaxServiceSlots(workerId) {
  const sub = getWorkerSubscription(workerId);
  return 3 + (sub ? sub.extraSlots : 0);
}

export function listRecommendedWorkers(city) {
  const cityLower = (city || '').toLowerCase();
  return db.workers.filter(w => {
    if (!w.subscription) return false;
    if (cityLower && w.city && w.city.toLowerCase() !== cityLower) return false;
    return true;
  }).sort((a, b) => {
    const tierOrder = { master: 0, pro: 1, plus: 2 };
    return (tierOrder[a.subscription.tier] || 9) - (tierOrder[b.subscription.tier] || 9);
  });
}

/* ── Client Subscriptions ── */
const CLIENT_SUB_TIERS = {
  preferente: { name: 'HoDe Preferente', price: 99, badge: false, recommendedPros: true, boostNeeds: true, aiDraft: false, prioritySupport: false },
  elite: { name: 'HoDe Elite', price: 199, badge: true, recommendedPros: true, boostNeeds: true, aiDraft: true, prioritySupport: true }
};

export function getClientSubscriptionTiers() {
  return CLIENT_SUB_TIERS;
}

export function subscribeClient(userId, tier) {
  if (!CLIENT_SUB_TIERS[tier]) return null;
  const user = findUserById(userId);
  if (!user) return null;
  user.clientSubscription = { tier, subscribedAt: now() };
  return { ...CLIENT_SUB_TIERS[tier], tier };
}

export function cancelClientSubscription(userId) {
  const user = findUserById(userId);
  if (!user || !user.clientSubscription) return false;
  user.clientSubscription = null;
  return true;
}

export function getClientSubscription(userId) {
  const user = findUserById(userId);
  if (!user || !user.clientSubscription) return null;
  const tier = user.clientSubscription.tier;
  return { tier, ...CLIENT_SUB_TIERS[tier], subscribedAt: user.clientSubscription.subscribedAt };
}

export function getMaxClientNeeds(userId) {
  const sub = getClientSubscription(userId);
  return sub ? 10 : 3;
}

/* ── Admin helpers ── */
export function listAllUsers() { return db.users; }
export function listAllHirings() { return db.hirings; }
export function listAllPayments() { return db.payments; }
export function getStats() {
  return {
    users: db.users.length,
    workers: db.workers.length,
    hirings: db.hirings.length,
    payments: db.payments.length,
    revenue: db.payments.reduce((s, p) => s + p.amount, 0),
    reviews: db.reviews.length
  };
}

/* ── Need Responses (workers respond to client needs) ── */
export function createNeedResponse({ needId, workerId, workerName, message }) {
  const r = { id: needResponseSeq++, needId, workerId, workerName, message, createdAt: now() };
  db.needResponses.push(r);
  return r;
}

export function listResponsesByNeed(needId) {
  return db.needResponses.filter(r => r.needId === needId).reverse();
}

export function listResponsesByWorker(workerId) {
  return db.needResponses.filter(r => r.workerId === workerId).reverse();
}

export function countResponsesByNeed(needId) {
  return db.needResponses.filter(r => r.needId === needId).length;
}

export function findClientNeedById(id) {
  return db.clientNeeds.find(n => n.id === id) || null;
}

/* ── Priority notification queue ── */
export function queueNotification({ userId, type, title, body, delayMs }) {
  const deliverAt = new Date(Date.now() + (delayMs || 0)).toISOString();
  db.notificationQueue.push({ userId, type, title, body, deliverAt, delivered: false });
}

export function deliverDueNotifications() {
  const nowMs = Date.now();
  const due = db.notificationQueue.filter(q => !q.delivered && new Date(q.deliverAt).getTime() <= nowMs);
  due.forEach(q => {
    createNotification({ userId: q.userId, type: q.type, title: q.title, body: q.body });
    q.delivered = true;
  });
  return due.length;
}

/* Notify workers of a new client need with priority timing */
export function notifyWorkersOfNeed(need) {
  db.workers.forEach(w => {
    if (!w.userId) return;
    const sub = getWorkerSubscription(w.id);
    let delayMs = 15 * 60 * 1000; // default 15 min
    if (sub) {
      if (sub.tier === 'master') delayMs = 0;
      else if (sub.tier === 'pro') delayMs = 2 * 60 * 1000; // 2 min
      else if (sub.tier === 'plus') delayMs = 5 * 60 * 1000; // 5 min
    }
    queueNotification({
      userId: w.userId,
      type: 'new_need',
      title: '📋 Nueva necesidad de cliente',
      body: `${need.userName} busca: ${need.title}`,
      delayMs
    });
  });
}

/* Notify client of a response to their need */
export function notifyClientOfResponse(need, workerName) {
  const user = findUserById(need.userId);
  if (!user) return;
  const clientSub = getClientSubscription(need.userId);
  let delayMs = 10 * 60 * 1000;
  if (clientSub) {
    if (clientSub.tier === 'elite') delayMs = 0;
    else if (clientSub.tier === 'preferente') delayMs = 3 * 60 * 1000;
  }
  queueNotification({
    userId: need.userId,
    type: 'need_response',
    title: '💬 Un profesional respondió tu necesidad',
    body: `${workerName} quiere ayudarte con: ${need.title}`,
    delayMs
  });
}

/* ── Worker Analytics ── */
export function trackWorkerView(workerId) {
  if (!db.workerAnalytics[workerId]) {
    db.workerAnalytics[workerId] = { views: 0, contacts: 0, viewsByDay: {}, contactsByDay: {} };
  }
  db.workerAnalytics[workerId].views++;
  const day = new Date().toISOString().slice(0, 10);
  db.workerAnalytics[workerId].viewsByDay[day] = (db.workerAnalytics[workerId].viewsByDay[day] || 0) + 1;
}

export function trackWorkerContact(workerId) {
  if (!db.workerAnalytics[workerId]) {
    db.workerAnalytics[workerId] = { views: 0, contacts: 0, viewsByDay: {}, contactsByDay: {} };
  }
  db.workerAnalytics[workerId].contacts++;
  const day = new Date().toISOString().slice(0, 10);
  db.workerAnalytics[workerId].contactsByDay[day] = (db.workerAnalytics[workerId].contactsByDay[day] || 0) + 1;
}

export function getWorkerAnalytics(workerId) {
  const a = db.workerAnalytics[workerId] || { views: 0, contacts: 0, viewsByDay: {}, contactsByDay: {} };
  // Calculate ranking among all workers
  const allWorkers = db.workers.filter(w => w.userId);
  const sortedByViews = allWorkers.map(w => ({
    id: w.id,
    views: (db.workerAnalytics[w.id] || { views: 0 }).views
  })).sort((x, y) => y.views - x.views);
  const rank = sortedByViews.findIndex(w => w.id === workerId) + 1;
  return { ...a, ranking: rank || allWorkers.length, totalWorkers: allWorkers.length };
}

/* ── Identity Validation ── */
export function submitIdentityValidation(userId, { fullName, documentId, documentType, selfieUrl }) {
  const user = findUserById(userId);
  if (!user) return null;
  user.identityValidation = {
    fullName,
    documentId,
    documentType: documentType || 'ine',
    selfieUrl: selfieUrl || '',
    status: 'pending',
    submittedAt: now()
  };
  return user.identityValidation;
}

export function maskDocument(value) {
  const v = String(value || '');
  return v.length <= 4 ? '••••' : '•'.repeat(v.length - 4) + v.slice(-4);
}

/* El número completo solo lo ve el administrador que revisa la solicitud. */
export function getIdentityValidation(userId, { full = false } = {}) {
  const user = findUserById(userId);
  if (!user || !user.identityValidation) return null;
  const v = user.identityValidation;
  return full ? v : { ...v, documentId: maskDocument(v.documentId) };
}

export function listPendingIdentityValidations() {
  return db.users
    .filter((u) => u.identityValidation && u.identityValidation.status === 'pending')
    .map((u) => ({ userId: u.id, name: u.name, email: u.email, role: u.role, ...u.identityValidation }));
}

/* Crea el administrador inicial si ADMIN_EMAIL/ADMIN_PASSWORD están definidos. */
export function ensureAdminUser({ email, passwordHash }) {
  const existing = findUserByEmail(email);
  if (existing) {
    if (existing.role !== 'admin') { existing.role = 'admin'; }
    return existing;
  }
  return createUser({ role: 'admin', name: 'Administrador', email, phone: '', city: '', passwordHash, emailVerified: true });
}

export function approveIdentityValidation(userId) {
  const user = findUserById(userId);
  if (!user || !user.identityValidation) return null;
  user.identityValidation.status = 'approved';
  user.identityValidation.approvedAt = now();
  // If worker, mark as verified
  const worker = findWorkerByUserId(userId);
  if (worker) worker.verified = true;
  return user.identityValidation;
}

export function rejectIdentityValidation(userId) {
  const user = findUserById(userId);
  if (!user || !user.identityValidation) return null;
  user.identityValidation.status = 'rejected';
  user.identityValidation.rejectedAt = now();
  return user.identityValidation;
}

/* ── Data Persistence (JSON file) ── */
/* ───────────── Persistencia ───────────── */
let adapter = null;

export async function initStorage() {
  adapter = createPersistence();
  await adapter.init();
  return { kind: adapter.kind, label: adapter.label };
}
export function storageKind() { return adapter ? adapter.kind : 'none'; }
export async function storagePing() { return adapter ? adapter.ping() : false; }
export async function closeStorage() { if (adapter) await adapter.close(); }

/* ── Sesiones (refresh tokens): se guardan con hash SHA-256, nunca el token en claro ── */
const hashToken = (token) => createHash('sha256').update(token).digest('hex');

export function rememberRefreshToken(token, userId, expiresAtMs) {
  db.refreshTokens.set(hashToken(token), { userId, expiresAt: expiresAtMs });
}
export function refreshTokenOwner(token) {
  const entry = db.refreshTokens.get(hashToken(token));
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) { db.refreshTokens.delete(hashToken(token)); return null; }
  return entry.userId;
}
export function forgetRefreshToken(token) { db.refreshTokens.delete(hashToken(token)); }
export function forgetUserRefreshTokens(userId) {
  for (const [hash, entry] of db.refreshTokens) if (entry.userId === userId) db.refreshTokens.delete(hash);
}

function buildSnapshot() {
  const nowMs = Date.now();
  return {
    users: db.users.map((u) => ({ ...u })),
    workers: db.workers,
    reviews: db.reviews,
    notifications: db.notifications,
    hirings: db.hirings,
    payments: db.payments,
    chats: db.chats,
    services: db.services,
    insuranceRequests: db.insuranceRequests,
    supportTickets: db.supportTickets,
    clientNeeds: db.clientNeeds,
    needResponses: db.needResponses,
    workerAnalytics: db.workerAnalytics,
    notificationQueue: db.notificationQueue,
    refreshTokens: [...db.refreshTokens].filter(([, v]) => v.expiresAt > nowMs).map(([hash, v]) => ({ hash, userId: v.userId, expiresAt: v.expiresAt })),
    sequences: { supportSeq, userSeq, chatSeq, messageSeq, reviewSeq, notificationSeq, hiringSeq, paymentSeq, workerSeq, serviceSeq, clientNeedSeq, needResponseSeq }
  };
}

/* Guardado coalescido: muchas mutaciones seguidas = un solo guardado; nunca dos a la vez. */
let _saving = null;
let _again = false;
let _debounce = null;

async function runSave() {
  if (!adapter) return;
  if (_saving) { _again = true; return _saving; }
  _saving = (async () => {
    try { await adapter.save(buildSnapshot()); }
    catch (e) { console.error('Error guardando datos:', e.message); }
  })();
  await _saving;
  _saving = null;
  if (_again) { _again = false; await runSave(); }
}

/** Programa un guardado (≈300 ms). Es seguro llamarla muchas veces. */
export function persistData() {
  if (_debounce) return;
  _debounce = setTimeout(() => { _debounce = null; runSave(); }, 300);
}

/** Guarda ya y espera a terminar (cierre ordenado). */
export async function flushData() {
  if (_debounce) { clearTimeout(_debounce); _debounce = null; }
  await runSave();
  if (_saving) await _saving;
}

export async function loadPersistedData() {
  let scrubbed = false;
  let snapshot = null;
  try { snapshot = await adapter.load(); }
  catch (e) { console.error('Error cargando datos:', e.message); throw e; }
  if (!snapshot) { console.log(`Sin datos previos en ${adapter.label}: se empieza vacío.`); return; }

  const replaceList = (target, list) => { if (Array.isArray(list)) { target.length = 0; list.forEach((x) => target.push(x)); } };
  if (snapshot.users) {
    db.users.length = 0;
    snapshot.users.forEach((u) => {
      /* Migración de seguridad: versiones anteriores guardaban la contraseña en claro. */
      if ('password' in u) { delete u.password; scrubbed = true; }
      db.users.push(u);
    });
  }
  if (snapshot.workers) {
    db.workers.length = 0;
    snapshot.workers.forEach((w) => {
      const isSample = w.sample || (!w.userId && w.id <= 6);
      if (isSample && !env.seedSampleData) return;
      db.workers.push(w);
    });
  }
  replaceList(db.reviews, snapshot.reviews);
  replaceList(db.notifications, snapshot.notifications);
  replaceList(db.hirings, snapshot.hirings);
  replaceList(db.payments, snapshot.payments);
  replaceList(db.chats, snapshot.chats);
  replaceList(db.services, snapshot.services);
  replaceList(db.insuranceRequests, snapshot.insuranceRequests);
  replaceList(db.supportTickets, snapshot.supportTickets);
  replaceList(db.clientNeeds, snapshot.clientNeeds);
  replaceList(db.needResponses, snapshot.needResponses);
  replaceList(db.notificationQueue, snapshot.notificationQueue);
  if (snapshot.workerAnalytics) Object.assign(db.workerAnalytics, snapshot.workerAnalytics);
  if (Array.isArray(snapshot.refreshTokens)) {
    const nowMs = Date.now();
    snapshot.refreshTokens.forEach((t) => { if (t.expiresAt > nowMs) db.refreshTokens.set(t.hash, { userId: t.userId, expiresAt: t.expiresAt }); });
  }
  if (snapshot.sequences) {
    const s = snapshot.sequences;
    if (s.userSeq) userSeq = s.userSeq;
    if (s.supportSeq) supportSeq = s.supportSeq;
    if (s.chatSeq) chatSeq = s.chatSeq;
    if (s.messageSeq) messageSeq = s.messageSeq;
    if (s.reviewSeq) reviewSeq = s.reviewSeq;
    if (s.notificationSeq) notificationSeq = s.notificationSeq;
    if (s.hiringSeq) hiringSeq = s.hiringSeq;
    if (s.paymentSeq) paymentSeq = s.paymentSeq;
    if (s.workerSeq) workerSeq = s.workerSeq;
    if (s.serviceSeq) serviceSeq = s.serviceSeq;
    if (s.clientNeedSeq) clientNeedSeq = s.clientNeedSeq;
    if (s.needResponseSeq) needResponseSeq = s.needResponseSeq;
  }
  console.log(`Datos cargados desde ${adapter.label} (${db.users.length} usuarios, ${db.workers.length} profesionales)`);
  if (scrubbed) { console.warn('Se eliminaron contraseñas en texto plano heredadas.'); persistData(); }
}

/* Guardado de seguridad cada 30 s (además del guardado tras cada cambio). */
let _saveTimer = null;
export function startAutoSave() {
  if (_saveTimer) return;
  _saveTimer = setInterval(() => runSave(), 30000);
}
export function stopAutoSave() {
  if (_saveTimer) { clearInterval(_saveTimer); _saveTimer = null; }
}
