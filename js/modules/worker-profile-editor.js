/**
 * Módulo de Edición de Perfil de Trabajador
 * Permite a usuarios con role=worker completar y editar su perfil profesional
 */
function initWorkerProfileEditor() {
  const profilePanel = document.getElementById('worker-profile-panel');
  const profileForm = document.getElementById('worker-profile-form');
  
  if (!profilePanel || !profileForm) return;

  let currentWorker = null;

  /**
   * Escaper HTML para prevenir XSS
   */
  function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  /**
   * Obtener el perfil del trabajador autenticado
   */
  async function loadWorkerProfile() {
    try {
      const response = await fetch('/api/workers/me/profile', {
        method: 'GET',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' }
      });

      if (!response.ok) {
        // Si 404, el perfil aún no existe (nuevo trabajador)
        if (response.status === 404) {
          showEmptyState();
          return;
        }
        throw new Error(`Status ${response.status}`);
      }

      const worker = await response.json();
      currentWorker = worker;
      populateForm(worker);
      showForm();
    } catch (error) {
      console.error('Error cargando perfil:', error);
      showEmptyState();
    }
  }

  /**
   * Mostrar estado vacío (nuevo trabajador)
   */
  function showEmptyState() {
    profilePanel.innerHTML = `
      <div style="text-align: center; padding: 2rem;">
        <h3>Completa tu perfil profesional</h3>
        <p>Los clientes podrán encontrarte cuando completes estos datos.</p>
      </div>
    `;
    showForm();
  }

  /**
   * Rellenar el form con datos del trabajador
   */
  function populateForm(worker) {
    document.getElementById('worker-name').value = worker.name || '';
    document.getElementById('worker-specialty').value = worker.specialty || '';
    document.getElementById('worker-city').value = worker.city || '';
    document.getElementById('worker-bio').value = worker.bio || '';
    document.getElementById('worker-hourly').value = worker.hourlyRate || '$0/h';
    document.getElementById('worker-response-time').value = worker.responseTime || '';
    document.getElementById('worker-latitude').value = worker.latitude || 0;
    document.getElementById('worker-longitude').value = worker.longitude || 0;
    
    // Tags (convertir array a string separado por comas)
    const tagsStr = (worker.tags && Array.isArray(worker.tags)) 
      ? worker.tags.join(', ') 
      : '';
    document.getElementById('worker-tags').value = tagsStr;

    // Mostrar estado de verificación
    const verifiedBadge = document.getElementById('worker-verified-badge');
    if (verifiedBadge) {
      if (worker.verified) {
        verifiedBadge.innerHTML = '✓ Verificado';
        verifiedBadge.style.color = '#22c55e';
      } else {
        verifiedBadge.innerHTML = '⊘ En revisión';
        verifiedBadge.style.color = '#f59e0b';
      }
    }
  }

  /**
   * Mostrar el form (crear si no existe)
   */
  function showForm() {
    if (profileForm.innerHTML.trim()) return; // Ya existe

    profileForm.innerHTML = `
      <form id="worker-profile-form-inner" style="display: grid; gap: 1rem;">
        <div>
          <label for="worker-name">Nombre completo *</label>
          <input 
            type="text" 
            id="worker-name" 
            required 
            placeholder="Tu nombre"
            style="width: 100%; padding: 0.75rem; border: 1px solid #ddd; border-radius: 8px; font-family: inherit;"
          />
        </div>

        <div>
          <label for="worker-specialty">Especialidad *</label>
          <input 
            type="text" 
            id="worker-specialty" 
            required 
            placeholder="Ej: Diseñador Web, Electricista, etc."
            style="width: 100%; padding: 0.75rem; border: 1px solid #ddd; border-radius: 8px; font-family: inherit;"
          />
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem;">
          <div>
            <label for="worker-city">Ciudad *</label>
            <input 
              type="text" 
              id="worker-city" 
              required 
              placeholder="Tu ciudad"
              style="width: 100%; padding: 0.75rem; border: 1px solid #ddd; border-radius: 8px; font-family: inherit;"
            />
          </div>

          <div>
            <label for="worker-hourly">Tarifa por hora</label>
            <input 
              type="text" 
              id="worker-hourly" 
              placeholder="Ej: $25/h"
              style="width: 100%; padding: 0.75rem; border: 1px solid #ddd; border-radius: 8px; font-family: inherit;"
            />
          </div>
        </div>

        <div>
          <label for="worker-response-time">Tiempo de respuesta</label>
          <input 
            type="text" 
            id="worker-response-time" 
            placeholder="Ej: Responde en 15 min"
            style="width: 100%; padding: 0.75rem; border: 1px solid #ddd; border-radius: 8px; font-family: inherit;"
          />
        </div>

        <div>
          <label for="worker-tags">Etiquetas (separadas por coma)</label>
          <input 
            type="text" 
            id="worker-tags" 
            placeholder="Ej: Web, E-commerce, SEO"
            style="width: 100%; padding: 0.75rem; border: 1px solid #ddd; border-radius: 8px; font-family: inherit;"
          />
        </div>

        <div>
          <label for="worker-bio">Sobre ti (Biografía)</label>
          <textarea 
            id="worker-bio" 
            placeholder="Cuéntales qué te hace especial..."
            rows="4"
            style="width: 100%; padding: 0.75rem; border: 1px solid #ddd; border-radius: 8px; font-family: inherit; resize: vertical;"
          ></textarea>
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem;">
          <div>
            <label for="worker-latitude">Latitud</label>
            <input 
              type="number" 
              id="worker-latitude" 
              step="0.0001"
              placeholder="4.7"
              style="width: 100%; padding: 0.75rem; border: 1px solid #ddd; border-radius: 8px; font-family: inherit;"
            />
          </div>

          <div>
            <label for="worker-longitude">Longitud</label>
            <input 
              type="number" 
              id="worker-longitude" 
              step="0.0001"
              placeholder="-74.0"
              style="width: 100%; padding: 0.75rem; border: 1px solid #ddd; border-radius: 8px; font-family: inherit;"
            />
          </div>
        </div>

        <div id="worker-verified-badge" style="padding: 0.75rem; background: #fef3c7; border-radius: 8px; text-align: center; font-size: 0.9rem; color: #f59e0b; font-weight: 500;"></div>

        <div id="worker-profile-status" style="padding: 0.75rem; border-radius: 8px; display: none; text-align: center;"></div>

        <button 
          type="submit" 
          class="btn btn-primary"
          style="padding: 0.75rem; border: none; border-radius: 8px; background: #4361ee; color: white; font-weight: 600; cursor: pointer; font-size: 1rem;"
        >
          💾 Guardar Cambios
        </button>

        <p style="font-size: 0.85rem; color: #666; margin-top: 1rem;">
          * Campos requeridos | Después de guardar, tu perfil aparecerá en nuestro directorio
        </p>
      </form>
    `;

    // Agregar event listener al formulario
    document.getElementById('worker-profile-form-inner').addEventListener('submit', saveProfile);
    
    // Agregar botón para obtener ubicación automática
    addGeolocationButton();
  }

  /**
   * Botón para obtener ubicación automática
   */
  function addGeolocationButton() {
    const latInput = document.getElementById('worker-latitude');
    const lngInput = document.getElementById('worker-longitude');
    
    if (!latInput || !lngInput) return;

    // Insertar botón debajo de los inputs
    const geoBtn = document.createElement('button');
    geoBtn.type = 'button';
    geoBtn.innerHTML = '📍 Usar mi ubicación actual';
    geoBtn.style.cssText = `
      padding: 0.5rem 1rem; 
      background: #7209b7; 
      color: white; 
      border: none; 
      border-radius: 6px; 
      cursor: pointer; 
      font-size: 0.9rem;
      margin-top: 0.5rem;
      grid-column: 1 / -1;
    `;

    geoBtn.addEventListener('click', function(e) {
      e.preventDefault();
      if (!navigator.geolocation) {
        alert('Tu navegador no soporta geolocalización');
        return;
      }

      geoBtn.disabled = true;
      geoBtn.innerHTML = '⏳ Obteniendo ubicación...';

      navigator.geolocation.getCurrentPosition(
        function(position) {
          latInput.value = position.coords.latitude.toFixed(4);
          lngInput.value = position.coords.longitude.toFixed(4);
          geoBtn.disabled = false;
          geoBtn.innerHTML = '✓ Ubicación obtenida';
          setTimeout(() => {
            geoBtn.innerHTML = '📍 Usar mi ubicación actual';
          }, 2000);
        },
        function(error) {
          geoBtn.disabled = false;
          geoBtn.innerHTML = '✗ Error obteniendo ubicación';
          console.error('Geolocalización error:', error);
          setTimeout(() => {
            geoBtn.innerHTML = '📍 Usar mi ubicación actual';
          }, 2000);
        }
      );
    });

    // Insertar después de los inputs de lat/lng
    const latContainer = latInput.parentElement.parentElement;
    latContainer.parentElement.insertBefore(geoBtn, latContainer.nextSibling);
  }

  /**
   * Guardar cambios del perfil
   */
  async function saveProfile(e) {
    e.preventDefault();

    const name = document.getElementById('worker-name').value.trim();
    const specialty = document.getElementById('worker-specialty').value.trim();
    const city = document.getElementById('worker-city').value.trim();
    const bio = document.getElementById('worker-bio').value.trim();
    const hourlyRate = document.getElementById('worker-hourly').value.trim();
    const responseTime = document.getElementById('worker-response-time').value.trim();
    const tagsStr = document.getElementById('worker-tags').value.trim();
    const latitude = parseFloat(document.getElementById('worker-latitude').value) || 0;
    const longitude = parseFloat(document.getElementById('worker-longitude').value) || 0;

    // Validar campos requeridos
    if (!name || !specialty || !city) {
      alert('Por favor completa los campos requeridos (nombre, especialidad, ciudad)');
      return;
    }

    // Convertir tags string a array
    const tags = tagsStr
      .split(',')
      .map(tag => tag.trim())
      .filter(tag => tag.length > 0)
      .slice(0, 10); // Máximo 10 tags

    const payload = {
      name,
      specialty,
      city,
      bio: bio || 'Profesional verificado en HoDe.',
      hourlyRate,
      responseTime,
      tags,
      latitude,
      longitude
    };

    const statusNode = document.getElementById('worker-profile-status');
    const btn = e.target.querySelector('button[type="submit"]');
    const originalText = btn.innerHTML;

    try {
      btn.disabled = true;
      btn.innerHTML = '⏳ Guardando...';

      const endpoint = currentWorker 
        ? '/api/workers/me/profile' 
        : '/api/workers/me/create';
      
      const method = currentWorker ? 'PATCH' : 'POST';

      const response = await fetch(endpoint, {
        method,
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Error guardando perfil');
      }

      const updated = await response.json();
      currentWorker = updated;

      // Mostrar mensaje de éxito
      statusNode.style.display = 'block';
      statusNode.style.background = '#dcfce7';
      statusNode.style.color = '#166534';
      statusNode.innerHTML = '✓ Perfil guardado exitosamente';
      btn.innerHTML = '✓ Guardado';

      // Disparar evento para que otros módulos se actualicen
      window.dispatchEvent(new CustomEvent('hode:workerProfileUpdated', { detail: updated }));

      // Resetear después de 2 segundos
      setTimeout(() => {
        statusNode.style.display = 'none';
        btn.disabled = false;
        btn.innerHTML = originalText;
      }, 2000);

      console.log('✓ Perfil de trabajador actualizado');
    } catch (error) {
      console.error('Error guardando perfil:', error);
      statusNode.style.display = 'block';
      statusNode.style.background = '#fee2e2';
      statusNode.style.color = '#991b1b';
      statusNode.innerHTML = '✗ ' + escapeHtml(error.message);
      btn.disabled = false;
      btn.innerHTML = originalText;
    }
  }

  /**
   * Inicializar: Escuchar cuando usuario inicia sesión
   */
  window.addEventListener('hode:authCompleted', () => {
    // Pequeño delay para asegurar que el usuario está autenticado
    setTimeout(() => {
      const user = window.HodeAuth?.getCurrentUser?.();
      if (user && user.role === 'worker') {
        loadWorkerProfile();
        showPanel();
      }
    }, 500);
  });

  // Escuchar cuando se muestre el dashboard
  window.addEventListener('hode:dashboardShown', () => {
    const user = window.HodeAuth?.getCurrentUser?.();
    if (user && user.role === 'worker') {
      loadWorkerProfile();
      showPanel();
    }
  });

  // Intentar cargar perfil al iniciar (si ya está autenticado)
  if (window.HodeAuth?.getCurrentUser?.()) {
    const user = window.HodeAuth.getCurrentUser();
    if (user && user.role === 'worker') {
      loadWorkerProfile();
      showPanel();
    }
  }

  /**
   * Mostrar el panel del trabajador
   */
  function showPanel() {
    if (profilePanel && profilePanel.classList) {
      profilePanel.classList.remove('dashboard__worker-profile--hidden');
    }
  }

  // Exponer función global
  window.HodeWorkerProfileEditor = {
    reload: loadWorkerProfile,
    getCurrentWorker: () => currentWorker
  };
}
