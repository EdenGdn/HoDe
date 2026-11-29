/* Panel de usuario con pestañas.
   No recrea ni renombra nada: reubica los bloques existentes (mismos ids) y muestra uno a la vez,
   así los demás módulos (dashboard, suscripciones, analíticas, historial, admin…) siguen funcionando igual. */
(function () {
  var dashboard = document.getElementById('dashboard');
  if (!dashboard) return;
  var container = dashboard.querySelector('.container') || dashboard;

  /* Reubicar secciones que estaban fuera del panel. */
  var panels = document.createElement('div');
  panels.className = 'dash-panels';
  container.appendChild(panels);
  ['hiring-history', 'admin-panel'].forEach(function (id) {
    var node = document.getElementById(id);
    if (node) { node.classList.add('dash-panel-embedded'); panels.appendChild(node); }
  });

  var TABS = [
    { id: 'overview', label: 'Resumen', icon: 'home', targets: ['.dashboard__grid'], roles: null },
    { id: 'inbox', label: 'Mensajes', icon: 'chat', targets: ['#pro-inbox'], roles: ['pro'], badgeKey: 'inbox' },
    { id: 'requests', label: 'Solicitudes', icon: 'list', targets: ['#pro-requests'], roles: ['pro'], badgeKey: 'requests' },
    { id: 'services', label: 'Mis servicios', icon: 'box', targets: ['#dashboard-pro-section'], roles: ['pro'] },
    { id: 'needs', label: 'Mis necesidades', icon: 'list', targets: ['#my-client-needs'], roles: ['client'] },
    { id: 'hirings', label: 'Contrataciones', icon: 'card', targets: ['#hiring-history'], roles: ['client', 'pro'] },
    { id: 'subscription', label: 'Suscripción', icon: 'award', targets: ['#subscription-panel', '#client-sub-panel'], roles: ['client', 'pro'], byRole: { pro: ['#subscription-panel'], client: ['#client-sub-panel'] } },
    { id: 'analytics', label: 'Analíticas', icon: 'chart', targets: ['#analytics-panel'], roles: ['pro'] },
    { id: 'admin', label: 'Administración', icon: 'shield', targets: ['#admin-panel'], roles: ['admin'] }
  ];

  /* Mover al contenedor de paneles los bloques que viven sueltos dentro del panel. */
  TABS.forEach(function (tab) {
    tab.nodes = tab.targets.map(function (sel) { return document.querySelector(sel); }).filter(Boolean);
    tab.nodes.forEach(function (node) {
      node.classList.add('dash-panel');
      if (node.parentNode !== panels) panels.appendChild(node);
    });
  });

  var bar = document.createElement('div');
  bar.className = 'dash-tabs';
  bar.setAttribute('role', 'tablist');
  bar.setAttribute('aria-label', 'Secciones del panel');
  var header = dashboard.querySelector('.dashboard__header');
  container.insertBefore(bar, header ? header.nextSibling : container.firstChild);

  var active = 'overview';
  var counts = { inbox: 0, requests: 0 };

  function role() {
    try {
      var s = window.HodeAuth && window.HodeAuth.getSession && window.HodeAuth.getSession();
      return s && s.role ? s.role : null;
    } catch (e) { return null; }
  }

  function visibleTabs() {
    var r = role();
    return TABS.filter(function (tab) { return !tab.roles || (r && tab.roles.indexOf(r) !== -1); });
  }

  function icon(name) {
    return '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
  }

  function render() {
    var tabs = visibleTabs();
    if (!tabs.some(function (t) { return t.id === active; })) active = 'overview';
    bar.innerHTML = tabs.map(function (tab) {
      var on = tab.id === active;
      return '<button type="button" role="tab" class="dash-tab' + (on ? ' is-active' : '') + '" id="dash-tab-' + tab.id + '" data-tab="' + tab.id + '"' +
        ' aria-selected="' + on + '" tabindex="' + (on ? '0' : '-1') + '">' + icon(tab.icon) + '<span>' + tab.label + '</span>' +
        (tab.badgeKey && counts[tab.badgeKey] > 0 ? '<span class="dash-tab__badge" aria-label="' + counts[tab.badgeKey] + ' pendientes">' + counts[tab.badgeKey] + '</span>' : '') + '</button>';
    }).join('');
    var r = role();
    TABS.forEach(function (tab) {
      var show = tab.id === active && tabs.indexOf(tab) !== -1;
      var mine = tab.byRole && r ? (tab.byRole[r] || []) : null;
      tab.nodes.forEach(function (node) {
        var belongs = !mine || mine.some(function (sel) { return node.matches(sel); });
        if (show && belongs) node.removeAttribute('data-tab-hidden'); else node.setAttribute('data-tab-hidden', '');
      });
    });
    /* Aviso honesto cuando los pagos aún no están conectados. */
    var cfg = window.HodeConfig || {};
    var notice = document.getElementById('dash-sub-notice');
    if (!notice) {
      notice = document.createElement('p');
      notice.id = 'dash-sub-notice';
      notice.className = 'dash-notice';
      notice.setAttribute('role', 'note');
      panels.insertBefore(notice, panels.firstChild);
    }
    var unavailable = !cfg.paymentsEnabled;
    notice.textContent = unavailable
      ? 'Las suscripciones aún no están disponibles: estamos conectando la pasarela de pago. Por ahora puedes ver los planes, pero no contratarlos.'
      : 'Modo demostración: la suscripción se activa sin cobro.';
    notice.hidden = !(active === 'subscription' && (unavailable || cfg.demoMode));
    scheduleEmptyCheck();
    /* El botón "Admin" de acciones rápidas solo existe para administradores. */
    var adminBtn = dashboard.querySelector('[data-dash-action="admin"]');
    if (adminBtn) adminBtn.hidden = role() !== 'admin';
  }

  var EMPTY_TEXT = {
    analytics: 'Las analíticas forman parte de la suscripción Master. Cuando las suscripciones estén disponibles podrás activarla desde la pestaña Suscripción.',
    services: 'No hay nada que mostrar todavía.',
    needs: 'No hay nada que mostrar todavía.',
    admin: 'Cargando el panel de administración…'
  };
  var emptyBox = document.createElement('p');
  emptyBox.className = 'dash-empty';
  emptyBox.hidden = true;
  panels.appendChild(emptyBox);
  var emptyTimer = null;
  function scheduleEmptyCheck() {
    clearTimeout(emptyTimer);
    emptyTimer = setTimeout(function () {
      var tab = TABS.filter(function (t) { return t.id === active; })[0];
      var visible = !tab || tab.id === 'overview' || tab.id === 'hirings' || tab.id === 'subscription' ||
        tab.nodes.some(function (n) { return !n.hasAttribute('data-tab-hidden') && n.offsetParent !== null; });
      emptyBox.textContent = EMPTY_TEXT[active] || '';
      emptyBox.hidden = visible;
    }, 250);
  }

  function activate(id, focus) {
    active = id;
    if (id === 'hirings') {
      var h = document.getElementById('hiring-history');
      if (h) h.classList.remove('hiring-history--hidden');
      window.dispatchEvent(new CustomEvent('hode:refreshHistory'));
    }
    if (id === 'admin') window.dispatchEvent(new CustomEvent('hode:showAdmin'));
    render();
    window.dispatchEvent(new CustomEvent('hode:tabShown', { detail: { id: id } }));
    if (focus) { var b = document.getElementById('dash-tab-' + id); if (b) b.focus(); }
  }

  bar.addEventListener('click', function (event) {
    var btn = event.target.closest('[data-tab]');
    if (btn) activate(btn.getAttribute('data-tab'));
  });

  bar.addEventListener('keydown', function (event) {
    var keys = { ArrowRight: 1, ArrowLeft: -1, Home: 'first', End: 'last' };
    if (!(event.key in keys)) return;
    var tabs = visibleTabs();
    var i = tabs.findIndex(function (t) { return t.id === active; });
    var next = keys[event.key] === 'first' ? 0 : keys[event.key] === 'last' ? tabs.length - 1 : (i + keys[event.key] + tabs.length) % tabs.length;
    event.preventDefault();
    activate(tabs[next].id, true);
  });

  /* Acciones rápidas del Resumen que equivalen a una pestaña (se atienden antes que el manejador antiguo). */
  var ACTION_TO_TAB = { history: 'hirings', subscriptions: 'subscription', admin: 'admin' };
  dashboard.addEventListener('click', function (event) {
    var action = event.target.closest('[data-dash-action]');
    var act = action && action.getAttribute('data-dash-action');
    var tab = act && (ACTION_TO_TAB[act] || (act === 'messages' && role() === 'pro' ? 'inbox' : null));
    if (!tab) return;
    event.stopImmediatePropagation();
    activate(tab);
    var top = bar.getBoundingClientRect().top + window.scrollY - (document.querySelector('.header') ? document.querySelector('.header').offsetHeight : 0) - 8;
    window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  }, true);

  function scrollToPanels() {
    var header = document.querySelector('.header');
    var top = bar.getBoundingClientRect().top + window.scrollY - (header ? header.offsetHeight : 0) - 8;
    window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  }

  /* El profesional no usa el panel lateral de mensajes (es el del cliente): va a su bandeja. */
  document.addEventListener('click', function (event) {
    if (role() !== 'pro') return;
    if (!event.target.closest('[data-mini-target="messages"]')) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    activate('inbox');
    scrollToPanels();
  }, true);

  /* Contadores en las pestañas (mensajes sin leer, solicitudes pendientes). */
  window.addEventListener('hode:inboxCounts', function (event) {
    counts = { inbox: (event.detail && event.detail.inbox) || 0, requests: (event.detail && event.detail.requests) || 0 };
    render();
  });
  window.addEventListener('hode:goToTab', function (event) { if (event.detail && event.detail.tab) activate(event.detail.tab); });

  /* Tocar una notificación lleva al lugar correspondiente. */
  window.addEventListener('hode:notificationOpen', function (event) {
    if (role() !== 'pro') return;
    var type = event.detail && event.detail.type;
    var tab = type === 'chat' ? 'inbox' : type === 'hiring' ? 'requests' : null;
    if (tab) { activate(tab); scrollToPanels(); }
  });

  window.addEventListener('hode:configReady', render);
  window.addEventListener('hode:authCompleted', function () { active = 'overview'; render(); });
  window.addEventListener('hode:authLogout', function () { active = 'overview'; render(); });

  /* Los módulos muestran/ocultan sus bloques al cargar el rol; se vuelve a evaluar sin bucles. */
  render();
  setTimeout(render, 600);
})();
