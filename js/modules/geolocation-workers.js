/**
 * Módulo de Geolocalización y Trabajadores Dinámicos
 * Obtiene ubicación del usuario, carga trabajadores cercanos de la API,
 * renderiza tarjetas dinámicas y pinta marcadores en el mapa Leaflet
 */
function initGeolocationWorkers() {
  const gridContainer = document.getElementById('professionals-grid');
  const mapContainer = document.getElementById('hode-map');
  
  if (!gridContainer || !mapContainer) return;

  // Estado
  let userLocation = null;
  let map = null;
  let markers = [];
  let workers = [];

  /**
   * Función auxiliar para escapar HTML y evitar XSS
   */
  function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  /**
   * Función para mostrar mensaje en el contenedor de tarjetas
   */
  function showMessage(message, type = 'info') {
    gridContainer.innerHTML = `
      <div class="professionals__empty" style="grid-column: 1/-1; text-align: center; padding: 2rem;">
        ${type === 'loading' ? '<p>⏳ ' + escapeHtml(message) + '</p>' : ''}
        ${type === 'error' ? '<h3>⚠️ ' + escapeHtml(message) + '</h3>' : ''}
        ${type === 'success' ? '<p>✓ ' + escapeHtml(message) + '</p>' : ''}
      </div>
    `;
  }

  /**
   * Obtener ubicación del usuario
   */
  function getUserLocation(callback) {
    showMessage('Obteniendo tu ubicación...', 'loading');

    if (!navigator.geolocation) {
      showMessage(
        'Tu navegador no soporta geolocalización. Mostrando todos los profesionales.',
        'error'
      );
      callback(null);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      function(position) {
        const { latitude, longitude } = position.coords;
        userLocation = { lat: latitude, lng: longitude };
        console.log('✓ Ubicación obtenida:', { lat: latitude, lng: longitude });
        callback({ lat: latitude, lng: longitude });
      },
      function(error) {
        console.warn('Geolocalización rechazada o error:', error.message);
        showMessage(
          error.code === 1
            ? 'Permiso de ubicación denegado. Mostrando profesionales generales.'
            : 'Error al obtener ubicación. Mostrando profesionales generales.',
          'error'
        );
        callback(null);
      },
      {
        enableHighAccuracy: false,
        timeout: 10000,
        maximumAge: 300000 // Cache 5 minutos
      }
    );
  }

  /**
   * Cargar trabajadores desde la API
   */
  async function loadWorkers(location) {
    try {
      showMessage('Cargando profesionales disponibles...', 'loading');

      let url = '/api/workers?limit=50';

      if (location) {
        url += `&lat=${location.lat}&lng=${location.lng}&distance=50000`;
      }

      const response = await fetch(url, {
        method: 'GET',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' }
      });

      if (!response.ok) {
        throw new Error(`API error: ${response.status}`);
      }

      const data = await response.json();

      if (!Array.isArray(data) || data.length === 0) {
        showMessage(
          location
            ? 'No hay profesionales disponibles en tu área. Intenta expandir la búsqueda.'
            : 'No hay profesionales disponibles en este momento.',
          'error'
        );
        return;
      }

      workers = data;
      renderWorkers(workers);
      renderMapMarkers(workers, location);
    } catch (error) {
      console.error('Error loading workers:', error);
      showMessage(
        'Error al cargar los profesionales. Por favor, intenta más tarde.',
        'error'
      );
    }
  }

  /**
   * Renderizar tarjetas de trabajadores
   */
  function renderWorkers(workersList) {
    if (!workersList || workersList.length === 0) {
      showMessage('No hay profesionales disponibles.', 'error');
      return;
    }

    const html = workersList
      .map(
        (worker) => `
        <article class="professional-card">
          <div class="professional-card__image">
            ${
              worker.avatar
                ? `<img src="${escapeHtml(worker.avatar)}" alt="${escapeHtml(worker.name)}" class="professional-card__photo">`
                : `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg, #4361ee, #7209b7);color:white;font-size:2rem;font-weight:700;">${worker.name.charAt(0).toUpperCase()}</div>`
            }
          </div>
          <div class="professional-card__content">
            <h3 class="professional-card__name">${escapeHtml(worker.name)}</h3>
            <p class="professional-card__specialty">
              ${escapeHtml(worker.specialty)} · ${escapeHtml(worker.city)}
            </p>
            <div class="professional-card__tags">
              ${(worker.tags || [])
                .slice(0, 3)
                .map(
                  (tag) =>
                    `<span class="professional-card__tag">${escapeHtml(tag)}</span>`
                )
                .join('')}
            </div>
            <div class="professional-card__rating">
              <span class="professional-card__stars">
                ${'★'.repeat(Math.round(worker.rating || 5))}${'☆'.repeat(5 - Math.round(worker.rating || 5))}
              </span>
              <span class="professional-card__rating-text">
                ${(worker.rating || 5).toFixed(1)} (${worker.reviewsCount || 0} reseñas)
              </span>
            </div>
            <p class="professional-card__specialty" style="margin-top: 0.5rem; font-size: 0.9rem; color: #666;">
              ${escapeHtml(worker.hourlyRate || '$20/h')} · ${escapeHtml(worker.responseTime || 'Responde pronto')}
            </p>
            <div class="professional-card__actions">
              <button 
                type="button" 
                class="btn btn-primary professional-card__button" 
                data-action="contact" 
                data-worker-id="${escapeHtml(worker._id)}"
              >
                Contactar
              </button>
              <button 
                type="button" 
                class="professional-card__profile" 
                data-action="profile" 
                data-worker-id="${escapeHtml(worker._id)}"
              >
                Ver perfil
              </button>
            </div>
          </div>
        </article>
      `
      )
      .join('');

    gridContainer.innerHTML = html;
    console.log(`✓ ${workersList.length} profesionales renderizados`);

    // Agregar event listeners a los botones
    attachWorkerEventListeners();
  }

  /**
   * Agregar event listeners a botones de contactar y ver perfil
   */
  function attachWorkerEventListeners() {
    gridContainer.querySelectorAll('[data-action="contact"]').forEach((btn) => {
      btn.addEventListener('click', function() {
        const workerId = this.dataset.workerId;
        const worker = workers.find((w) => w._id === workerId);
        if (worker) {
          console.log('Contactar a:', worker.name);
          // Disparar evento personalizado para que otros módulos lo manejen
          window.dispatchEvent(
            new CustomEvent('hode:contactWorker', { detail: worker })
          );
        }
      });
    });

    gridContainer.querySelectorAll('[data-action="profile"]').forEach((btn) => {
      btn.addEventListener('click', function() {
        const workerId = this.dataset.workerId;
        const worker = workers.find((w) => w._id === workerId);
        if (worker) {
          console.log('Ver perfil de:', worker.name);
          // Disparar evento personalizado
          window.dispatchEvent(
            new CustomEvent('hode:openWorkerProfile', { detail: worker })
          );
        }
      });
    });
  }

  /**
   * Inicializar mapa Leaflet
   */
  function initMap(center) {
    if (map) {
      // Si el mapa ya existe, solo re-centrarlo
      map.setView(center, 13);
      return;
    }

    // Esperar a que Leaflet esté cargado
    if (!window.L) {
      console.warn('Leaflet no está cargado aún');
      return;
    }

    const defaultCenter = center || [4.7, -74.0]; // Bogotá por defecto
    map = window.L.map('hode-map', {
      center: defaultCenter,
      zoom: 13,
      scrollWheelZoom: false
    });

    // Capa de OpenStreetMap
    window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19
    }).addTo(map);

    console.log('✓ Mapa inicializado en', defaultCenter);
  }

  /**
   * Renderizar marcadores en el mapa
   */
  function renderMapMarkers(workersList, userLocation) {
    if (!map) {
      initMap(userLocation ? [userLocation.lat, userLocation.lng] : [4.7, -74.0]);
    }

    // Limpiar marcadores anteriores
    markers.forEach((marker) => {
      map.removeLayer(marker);
    });
    markers = [];

    // Agregar marcador del usuario si tenemos su ubicación
    if (userLocation) {
      const userMarker = window.L.marker(
        [userLocation.lat, userLocation.lng],
        {
          icon: window.L.icon({
            iconUrl:
              'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIzMiIgaGVpZ2h0PSIzMiIgdmlld0JveD0iMCAwIDMyIDMyIj48Y2lyY2xlIGN4PSIxNiIgY3k9IjE2IiByPSI4IiBmaWxsPSIjNDM2MWVlIiBzdHJva2U9IiNmZmYiIHN0cm9rZS13aWR0aD0iMiIvPjwvc3ZnPg==',
            iconSize: [32, 32],
            iconAnchor: [16, 16],
            popupAnchor: [0, -16]
          })
        }
      )
        .addTo(map)
        .bindPopup('<strong>Tu ubicación</strong>');

      markers.push(userMarker);
    }

    // Agregar marcadores de trabajadores
    workersList.forEach((worker) => {
      if (worker.latitude !== undefined && worker.longitude !== undefined) {
        const workerMarker = window.L.marker([worker.latitude, worker.longitude], {
          icon: window.L.icon({
            iconUrl:
              'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIzMiIgaGVpZ2h0PSQwIiB2aWV3Qm94PSIwIDAgMzIgNDgiPjxwYXRoIGQ9Ik0xNiAwQzEwIDAgNiA0IDYgMTBjMCA4IDE2IDMyIDE2IDMyczE2LTI0IDE2LTMyYzAtNi00LTEwLTEwLTEweiIgZmlsbD0iIzcyMDliNyIgc3Ryb2tlPSIjZmZmIiBzdHJva2Utd2lkdGg9IjIiLz48Y2lyY2xlIGN4PSIxNiIgY3k9IjEwIiByPSI0IiBmaWxsPSIjZmZmIi8+PC9zdmc+',
            iconSize: [32, 48],
            iconAnchor: [16, 48],
            popupAnchor: [0, -48]
          })
        })
          .addTo(map)
          .bindPopup(`
            <strong>${escapeHtml(worker.name)}</strong><br>
            <small>${escapeHtml(worker.specialty)}</small><br>
            <small>⭐ ${(worker.rating || 5).toFixed(1)}</small>
          `);

        markers.push(workerMarker);
      }
    });

    // Ajustar zoom para que se vean todos los marcadores
    if (markers.length > 0) {
      const group = window.L.featureGroup(markers);
      map.fitBounds(group.getBounds(), { padding: [50, 50] });
    }

    console.log(`✓ ${markers.length} marcadores agregados al mapa`);
  }

  /**
   * Esperar a que Leaflet esté disponible
   */
  function waitForLeaflet(callback, maxTries = 50) {
    let tries = 0;
    const interval = setInterval(() => {
      if (window.L) {
        clearInterval(interval);
        callback();
      } else if (tries > maxTries) {
        clearInterval(interval);
        console.warn('Leaflet no se cargó en tiempo');
      }
      tries++;
    }, 100);
  }

  /**
   * Inicialización principal
   */
  waitForLeaflet(() => {
    getUserLocation((location) => {
      // Esperar un poco antes de cargar trabajadores
      setTimeout(() => {
        loadWorkers(location);
      }, 300);
    });
  });

  // Exponer funciones globales para debugging/testing
  window.HodeGeoWorkers = {
    reload: () => {
      getUserLocation((location) => {
        loadWorkers(location);
      });
    },
    getWorkers: () => workers,
    getUserLocation: () => userLocation
  };
}
