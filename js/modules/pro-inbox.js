/* Bandeja del profesional: conversaciones con clientes y solicitudes de contratación recibidas.
   Todo viene del servidor (GET /api/chats, /api/hirings/received); no hay datos simulados. */
(function () {
  var inbox = document.getElementById('pro-inbox');
  var requests = document.getElementById('pro-requests');
  if (!inbox || !requests || !window.HodeApi) return;

  var esc = window.HodeUtil.esc;
  var API = window.HodeApi;

  var els = {
    layout: document.getElementById('inbox-layout'),
    list: document.getElementById('inbox-list'),
    empty: document.getElementById('inbox-empty'),
    thread: document.getElementById('inbox-thread'),
    title: document.getElementById('inbox-thread-title'),
    messages: document.getElementById('inbox-messages'),
    error: document.getElementById('inbox-error'),
    form: document.getElementById('inbox-form'),
    input: document.getElementById('inbox-input'),
    back: document.getElementById('inbox-back'),
    reqList: document.getElementById('requests-list'),
    reqEmpty: document.getElementById('requests-empty'),
    reqError: document.getElementById('requests-error')
  };

  var state = { chats: [], active: null, hirings: [], tick: 0 };

  var STATUS = { pending: 'Pendiente', active: 'En curso', completed: 'Completada', cancelled: 'Cancelada' };

  function session() {
    try { return window.HodeAuth && window.HodeAuth.getSession && window.HodeAuth.getSession(); } catch (e) { return null; }
  }
  function isPro() { var s = session(); return Boolean(s && s.role === 'pro'); }

  /* ── "Visto": se recuerda el último mensaje leído de cada conversación ── */
  function seenKey() { var s = session(); return 'hode_inbox_seen_' + (s ? s.id : 'x'); }
  function readSeen() { try { return JSON.parse(localStorage.getItem(seenKey()) || '{}'); } catch (e) { return {}; } }
  function markSeen(chatId, messageId) {
    try { var seen = readSeen(); if (!seen[chatId] || seen[chatId] < messageId) { seen[chatId] = messageId; localStorage.setItem(seenKey(), JSON.stringify(seen)); } } catch (e) { /* sin almacenamiento */ }
  }
  function isUnread(chat) {
    var last = chat.lastMessage;
    return Boolean(last && last.from === 'user' && last.id > (readSeen()[chat.id] || 0));
  }

  function timeAgo(date) {
    var diff = (Date.now() - new Date(date).getTime()) / 1000;
    if (!isFinite(diff) || diff < 60) return 'ahora';
    if (diff < 3600) return Math.floor(diff / 60) + ' min';
    if (diff < 86400) return Math.floor(diff / 3600) + ' h';
    return Math.floor(diff / 86400) + ' d';
  }
  function money(n) { return '$' + Number(n || 0).toLocaleString('es-MX') + ' MXN'; }

  function emitCounts() {
    var unread = state.chats.filter(isUnread).length;
    var pending = state.hirings.filter(function (h) { return h.status === 'pending'; }).length;
    window.dispatchEvent(new CustomEvent('hode:inboxCounts', { detail: { inbox: unread, requests: pending } }));
  }

  function showError(node, text) { node.textContent = text; node.hidden = !text; }
  function failure(error) { return (error && error.message) || 'No pudimos completar la acción. Inténtalo de nuevo.'; }

  /* ───────────── Conversaciones ───────────── */
  function renderList() {
    var chats = state.chats.slice().sort(function (a, b) {
      var ta = a.lastMessage ? new Date(a.lastMessage.createdAt).getTime() : 0;
      var tb = b.lastMessage ? new Date(b.lastMessage.createdAt).getTime() : 0;
      return tb - ta;
    });
    els.empty.hidden = chats.length > 0;
    els.list.innerHTML = chats.map(function (chat) {
      var last = chat.lastMessage;
      var preview = last ? (last.from === 'worker' ? 'Tú: ' : '') + last.content : 'Sin mensajes';
      var unread = isUnread(chat);
      return '<li><button type="button" class="inbox__item' + (state.active === chat.id ? ' is-active' : '') + (unread ? ' is-unread' : '') + '" data-chat="' + chat.id + '">' +
        '<span class="inbox__avatar" aria-hidden="true">' + esc((chat.counterpartName || '?').charAt(0)) + '</span>' +
        '<span class="inbox__meta"><strong>' + esc(chat.counterpartName || 'Cliente') + '</strong><small>' + esc(preview) + '</small></span>' +
        '<span class="inbox__side">' + (last ? '<time>' + timeAgo(last.createdAt) + '</time>' : '') + (unread ? '<span class="inbox__dot" aria-label="Mensaje nuevo"></span>' : '') + '</span>' +
        '</button></li>';
    }).join('');
  }

  async function loadChats() {
    try {
      var all = await API.listChats();
      state.chats = (all || []).filter(function (c) { return c.role === 'worker'; });
      renderList();
      emitCounts();
    } catch (error) { /* sin conexión: se reintenta en el siguiente ciclo */ }
  }

  function renderMessages(messages, stickToBottom) {
    var box = els.messages;
    var nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
    box.innerHTML = messages.map(function (m) {
      var cls = m.from === 'worker' ? 'is-own' : m.from === 'system' ? 'is-system' : 'is-other';
      return '<div class="inbox__bubble ' + cls + '">' + esc(m.content) + (m.from === 'system' ? '' : '<time>' + timeAgo(m.createdAt) + '</time>') + '</div>';
    }).join('');
    if (stickToBottom || nearBottom) box.scrollTop = box.scrollHeight;
  }

  async function loadThread(stick) {
    if (!state.active) return;
    try {
      var messages = await API.getMessages(state.active);
      renderMessages(messages, stick);
      var real = messages.filter(function (m) { return m.from !== 'system'; });
      if (real.length) markSeen(state.active, real[real.length - 1].id);
      renderList();
      emitCounts();
    } catch (error) { showError(els.error, failure(error)); }
  }

  function openThread(chatId) {
    var chat = state.chats.filter(function (c) { return c.id === chatId; })[0];
    if (!chat) return;
    state.active = chatId;
    els.title.textContent = chat.counterpartName || 'Cliente';
    els.thread.hidden = false;
    els.layout.classList.add('has-thread');
    showError(els.error, '');
    renderList();
    loadThread(true);
    els.input.focus({ preventScroll: true });
  }

  function closeThread() {
    state.active = null;
    els.thread.hidden = true;
    els.layout.classList.remove('has-thread');
    renderList();
  }

  els.list.addEventListener('click', function (event) {
    var btn = event.target.closest('[data-chat]');
    if (btn) openThread(Number(btn.getAttribute('data-chat')));
  });
  els.back.addEventListener('click', closeThread);

  els.form.addEventListener('submit', async function (event) {
    event.preventDefault();
    var text = els.input.value.trim();
    if (!text || !state.active) return;
    var button = els.form.querySelector('button[type="submit"]');
    button.disabled = true;
    showError(els.error, '');
    try {
      await API.sendMessage(state.active, text);
      els.input.value = '';
      await loadThread(true);
      await loadChats();
    } catch (error) {
      showError(els.error, failure(error));
    } finally {
      button.disabled = false;
      els.input.focus({ preventScroll: true });
    }
  });

  /* ───────────── Solicitudes ───────────── */
  function actionsFor(h) {
    var chatBtn = '<button type="button" class="btn btn-secondary btn--sm" data-act="chat" data-id="' + h.id + '">Escribir al cliente</button>';
    if (h.status === 'pending') {
      return '<button type="button" class="btn btn-primary btn--sm" data-act="accept" data-id="' + h.id + '">Aceptar</button>' +
        '<button type="button" class="btn btn-secondary btn--sm" data-act="decline" data-id="' + h.id + '">Rechazar</button>' + chatBtn;
    }
    if (h.status === 'active') {
      return chatBtn + '<button type="button" class="btn btn-ghost btn--sm" data-act="cancel" data-id="' + h.id + '">Cancelar servicio</button>';
    }
    return chatBtn;
  }

  function renderRequests() {
    els.reqEmpty.hidden = state.hirings.length > 0;
    els.reqList.innerHTML = state.hirings.map(function (h) {
      return '<article class="request request--' + esc(h.status) + '">' +
        '<header class="request__head"><strong>' + esc(h.clientName || 'Cliente') + '</strong><span class="request__status">' + esc(STATUS[h.status] || h.status) + '</span></header>' +
        '<p class="request__desc">' + esc(h.description) + '</p>' +
        '<p class="request__meta"><span class="request__amount">' + money(h.amount) + '</span><span>' + timeAgo(h.createdAt) + '</span></p>' +
        '<div class="request__actions">' + actionsFor(h) + '</div></article>';
    }).join('');
  }

  async function loadRequests() {
    try {
      state.hirings = (await API.listReceivedHirings()) || [];
      renderRequests();
      emitCounts();
    } catch (error) { /* se reintenta */ }
  }

  async function changeStatus(id, status, doneText) {
    showError(els.reqError, '');
    try {
      await API.updateHiringStatus(id, status);
      await loadRequests();
    } catch (error) {
      showError(els.reqError, failure(error));
    }
  }

  els.reqList.addEventListener('click', async function (event) {
    var btn = event.target.closest('[data-act]');
    if (!btn) return;
    var id = Number(btn.getAttribute('data-id'));
    var act = btn.getAttribute('data-act');
    if (act === 'accept') return changeStatus(id, 'active');
    if (act === 'decline') { if (window.confirm('¿Rechazar esta solicitud? El cliente recibirá un aviso.')) changeStatus(id, 'cancelled'); return; }
    if (act === 'cancel') { if (window.confirm('¿Cancelar este servicio en curso? El cliente recibirá un aviso.')) changeStatus(id, 'cancelled'); return; }
    if (act === 'chat') {
      btn.disabled = true;
      try {
        var chat = await API.openChatFromHiring(id);
        await loadChats();
        window.dispatchEvent(new CustomEvent('hode:goToTab', { detail: { tab: 'inbox' } }));
        openThread(chat.id);
      } catch (error) {
        showError(els.reqError, failure(error));
      } finally { btn.disabled = false; }
    }
  });

  /* ───────────── Ciclo de vida ───────────── */
  window.addEventListener('hode:tabShown', function (event) {
    if (!isPro()) return;
    var tab = event.detail && event.detail.id;
    if (tab === 'inbox') loadChats();
    if (tab === 'requests') loadRequests();
  });

  function refreshAll() { if (isPro()) { loadChats(); loadRequests(); } }
  window.addEventListener('hode:authCompleted', function () { setTimeout(refreshAll, 200); });
  window.addEventListener('hode:authLogout', function () {
    state = { chats: [], active: null, hirings: [], tick: 0 };
    closeThread(); renderList(); renderRequests(); emitCounts();
  });

  /* Sondeo suave: mensajes cada 8 s, solicitudes cada ~32 s. Solo con la pestaña visible. */
  setInterval(function () {
    if (!isPro() || document.hidden) return;
    state.tick += 1;
    loadChats();
    if (state.active) loadThread(false);
    if (state.tick % 4 === 0) loadRequests();
  }, 8000);

  setTimeout(refreshAll, 700);
})();
