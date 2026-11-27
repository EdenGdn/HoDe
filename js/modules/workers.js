  var esc = window.HodeUtil.esc;
// Módulo de trabajadores: render, búsqueda, filtros y perfil
function initWorkers() {

  const searchInput = document.getElementById('worker-search');
  const filtersContainer = document.getElementById('worker-filters');
  const grid = document.getElementById('professionals-grid');
  const modal = document.getElementById('worker-modal');
  const modalContent = document.getElementById('worker-modal-content');

  if (!searchInput || !filtersContainer || !grid || !modal || !modalContent) {
    return;
  }

  let workers = [];
  let loadState = 'loading'; /* loading | ready | error */
  let query = '';
  let activeTag = 'Todos';
  let allTags = ['Todos'].concat([...new Set(workers.flatMap(worker => worker.tags))]);

  function enrichWorker(worker) {
    /* La foto se sirve desde el backend; la versión en la URL permite caché larga. */
    var avatar = worker.avatarVersion
      ? (window.HodeApiBase || '') + '/api/workers/' + worker.id + '/avatar?v=' + worker.avatarVersion
      : '';

    return {
      id: worker.id,
      name: worker.name,
      specialty: worker.specialty,
      rating: 0, /* HoDe aún no tiene reseñas por profesional: no se muestra calificación inventada */
      reviewsCount: 0,
      city: worker.city,
      hourly: 'Precio a convenir',
      response: '',
      tags: worker.tags || [],
      about: worker.bio || 'Este profesional aún no agregó una descripción.',
      reviews: [],
      avatar: worker.avatar || avatar,
      userId: worker.userId || null,
      verified: Boolean(worker.verified),
      experience: worker.experience || null,
      subscription: worker.subscription || null
    };
  }

  function syncWorkerRegistry() {
    window.HodeWorkers = {
      findById: function(id) {
        return workers.find(function(item) { return item.id === id; }) || null;
      },
      list: function() {
        return workers.slice();
      }
    };
  }

  function starString(rating) {
    return `${'★'.repeat(Math.round(rating))}${'☆'.repeat(5 - Math.round(rating))}`;
  }

  function renderFilters() {
    filtersContainer.innerHTML = allTags.map(tag => `
      <button
        type="button"
        class="professionals__filter ${activeTag === tag ? 'is-active' : ''}"
        data-tag="${esc(tag)}"
      >${esc(tag)}</button>
    `).join('');
  }

  function recalculateTags() {
    allTags = ['Todos'].concat([...new Set(workers.flatMap(worker => worker.tags))]);
    if (!allTags.includes(activeTag)) {
      activeTag = 'Todos';
    }
  }

  function workerMatches(worker) {
    const normalizedQuery = query.trim().toLowerCase();
    const text = `${worker.name} ${worker.specialty} ${worker.tags.join(' ')} ${worker.city}`.toLowerCase();
    const matchesQuery = normalizedQuery ? text.includes(normalizedQuery) : true;
    const matchesTag = activeTag === 'Todos' ? true : worker.tags.includes(activeTag);
    return matchesQuery && matchesTag;
  }

  function getAvatarHtml(worker) {
    if (worker.avatar) {
      /* Solo imágenes embebidas o rutas propias; el nombre se escapa para el atributo alt. */
      if (/^(https?:\/\/[^/\s]+)?\/api\/workers\/\d+\/avatar\?v=\d+$/.test(worker.avatar)) {
        return '<img class="professional-card__photo" src="' + esc(worker.avatar) + '" alt="' + esc(worker.name) + '" loading="lazy">';
      }
    }
    return worker.name.charAt(0);
  }

  function getSealHtml(worker) {
    if (!worker.subscription || !worker.subscription.tier) return '';
    var seals = {
      plus: { icon: '', label: 'HoDe Plus', css: 'plus' },
      pro: { icon: '', label: 'HoDe Pro', css: 'pro' },
      master: { icon: '', label: 'HoDe Master', css: 'master' }
    };
    var s = seals[worker.subscription.tier];
    if (!s) return '';
    return ' <span class="worker-seal worker-seal--' + s.css + '">' + s.icon + ' ' + s.label + '</span>';
  }

  function getMasterPhotoClass(worker) {
    if (worker.subscription && worker.subscription.tier === 'master') return ' professional-card--master-photos';
    return '';
  }

  function renderGrid() {
    const filtered = workers.filter(workerMatches);

    if (loadState === 'loading') {
      grid.innerHTML = '<div class="professionals__empty" role="status"><p>Cargando profesionales…</p></div>';
      return;
    }

    if (loadState === 'error') {
      grid.innerHTML = `
        <div class="professionals__empty" role="alert">
          <h3>No pudimos cargar los profesionales</h3>
          <p>Revisa tu conexión e inténtalo de nuevo.</p>
          <button type="button" class="btn btn-secondary" data-action="retry-load">Reintentar</button>
        </div>
      `;
      return;
    }

    if (!workers.length) {
      grid.innerHTML = `
        <div class="professionals__empty">
          <h3>Todavía no hay profesionales registrados</h3>
          <p>Sé de los primeros en ofrecer tus servicios en HoDe.</p>
          <button type="button" class="btn btn-primary" data-open-auth="pro">Ofrecer mis servicios</button>
        </div>
      `;
      return;
    }

    if (!filtered.length) {
      grid.innerHTML = `
        <div class="professionals__empty">
          <h3>No encontramos resultados con esos filtros</h3>
          <p>Prueba con otra especialidad o quita un filtro.</p>
        </div>
      `;
      return;
    }

    // Sort: subscribed workers first, by tier priority
    const tierOrder = { master: 0, pro: 1, plus: 2 };
    const sorted = filtered.slice().sort(function(a, b) {
      var aT = a.subscription && a.subscription.tier ? tierOrder[a.subscription.tier] : 9;
      var bT = b.subscription && b.subscription.tier ? tierOrder[b.subscription.tier] : 9;
      if (aT !== bT) return aT - bT;
      return 0;
    });

    grid.innerHTML = sorted.map(worker => `
      <article class="professional-card${getMasterPhotoClass(worker)}">
        <div class="professional-card__image${worker.avatar ? ' professional-card__image--has-photo' : ''}">${getAvatarHtml(worker)}</div>
        <div class="professional-card__content">
          <h3 class="professional-card__name">${esc(worker.name)}${getSealHtml(worker)}</h3>
          <p class="professional-card__specialty">${esc(worker.specialty)} · ${esc(worker.city)}</p>
          <div class="professional-card__tags">
            ${worker.tags.map(tag => `<span class="professional-card__tag">${esc(tag)}</span>`).join('')}
          </div>
          <div class="professional-card__rating">
            <span class="professional-card__rating-text">${worker.reviewsCount > 0 ? starString(worker.rating) + ' ' + esc(worker.rating) + ' (' + esc(worker.reviewsCount) + ' reseñas)' : 'Aún sin reseñas'}</span>
          </div>
          <p class="professional-card__specialty">${esc(worker.hourly)}${worker.response ? ' · ' + esc(worker.response) : ''}</p>
          <div class="professional-card__actions">
            <button type="button" class="btn btn-primary professional-card__button" data-action="contact" data-worker-id="${worker.id}">Contactar</button>
            <button type="button" class="professional-card__profile" data-action="profile" data-worker-id="${worker.id}">Ver perfil</button>
          </div>
        </div>
      </article>
    `).join('');
  }

  function openModal(worker) {
    modalContent.innerHTML = `
      <div class="worker-profile__header">
        <div class="worker-profile__avatar">${esc(worker.name.charAt(0))}</div>
        <div class="worker-profile__meta">
          <h3 id="worker-modal-title">${esc(worker.name)}</h3>
          <p>${esc(worker.specialty)} · ${esc(worker.city)}</p>
          <p>${worker.reviewsCount > 0 ? esc(worker.rating) + ' (' + esc(worker.reviewsCount) + ' reseñas) · ' : 'Aún sin reseñas · '}${esc(worker.hourly)}</p>
        </div>
      </div>

      <section class="worker-profile__about">
        <h4>Sobre ${esc(worker.name.split(' ')[0])}</h4>
        <p>${esc(worker.about)}</p>
      </section>

      <section>
        <h4>Reseñas destacadas</h4>
        <div class="worker-profile__reviews">
          ${worker.reviews.map(review => `
            <article class="worker-profile__review">
              <strong>${esc(review.author)}</strong>
              <p>${esc(review.text)}</p>
            </article>
          `).join('')}
        </div>
      </section>

      <section>
        <h4>Dejar un comentario</h4>
        <form class="worker-profile__comment-form" data-comment-form="${worker.id}">
          <textarea maxlength="320" placeholder="Comparte tu experiencia con este profesional" required></textarea>
          <div class="worker-profile__actions">
            <button type="submit" class="btn btn-primary">Publicar comentario</button>
            <button type="button" class="btn btn-secondary" data-action="contact" data-worker-id="${worker.id}">Contactar ahora</button>
          </div>
        </form>
      </section>
    `;

    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
  }

  function closeModal() {
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
  }

  function notifyChat(worker) {
    window.dispatchEvent(new CustomEvent('hode:startChat', { detail: { worker } }));
  }

  filtersContainer.addEventListener('click', function(event) {
    const target = event.target.closest('[data-tag]');
    if (!target) {
      return;
    }
    activeTag = target.getAttribute('data-tag');
    renderFilters();
    renderGrid();
  });

  searchInput.addEventListener('input', function(event) {
    query = event.target.value;
    renderGrid();
  });

  grid.addEventListener('click', function(event) {
    const button = event.target.closest('[data-action]');
    if (!button) {
      return;
    }

    if (button.getAttribute('data-action') === 'retry-load') {
      loadState = 'loading';
      renderGrid();
      loadWorkersFromApi();
      return;
    }

    const workerId = Number(button.getAttribute('data-worker-id'));
    const worker = workers.find(item => item.id === workerId);
    if (!worker) {
      return;
    }

    if (button.getAttribute('data-action') === 'contact') {
      notifyChat(worker);
      return;
    }

    if (button.getAttribute('data-action') === 'profile') {
      window.dispatchEvent(new CustomEvent('hode:openPublicProfile', { detail: { worker: worker } }));
    }
  });

  modal.addEventListener('click', function(event) {
    if (event.target.closest('[data-close-modal]')) {
      closeModal();
      return;
    }

    const button = event.target.closest('[data-action="contact"]');
    if (button) {
      const workerId = Number(button.getAttribute('data-worker-id'));
      const worker = workers.find(item => item.id === workerId);
      if (worker) {
        notifyChat(worker);
      }
      closeModal();
    }
  });

  modalContent.addEventListener('submit', function(event) {
    const form = event.target.closest('[data-comment-form]');
    if (!form) {
      return;
    }

    event.preventDefault();
    const workerId = Number(form.getAttribute('data-comment-form'));
    const textarea = form.querySelector('textarea');
    const text = textarea.value.trim();
    if (!text) {
      return;
    }

    const worker = workers.find(item => item.id === workerId);
    if (!worker) {
      return;
    }

    worker.reviews.unshift({ author: 'Usuario HoDe', text: text });
    worker.reviewsCount += 1;
    openModal(worker);
    renderGrid();
  });

  document.addEventListener('keydown', function(event) {
    if (event.key === 'Escape' && modal.classList.contains('is-open')) {
      closeModal();
    }
  });

  async function loadWorkersFromApi() {
    if (!window.HodeApi) {
      loadState = 'error';
      renderGrid();
      return;
    }

    try {
      const response = await window.HodeApi.listWorkers({ search: '', tag: '' });
      workers = Array.isArray(response) ? response.map(enrichWorker) : [];
      loadState = 'ready';
      recalculateTags();
      renderFilters();
      renderGrid();
      syncWorkerRegistry();
      window.dispatchEvent(new CustomEvent('hode:workersLoaded', { detail: { count: workers.length } }));
    } catch (error) {
      loadState = 'error';
      renderGrid();
    }
  }

  window.addEventListener('hode:avatarChanged', function () { loadWorkersFromApi(); });
  syncWorkerRegistry();
  renderFilters();
  renderGrid();
  loadWorkersFromApi();
}
