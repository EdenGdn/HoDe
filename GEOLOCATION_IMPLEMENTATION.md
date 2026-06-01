# Implementación de Geolocalización y Trabajadores Dinámicos - HoDe

**Fecha**: Junio 2026  
**Estado**: ✅ Completamente Implementado  
**Componentes**: Backend + Frontend

---

## 📋 Resumen Ejecutivo

Se ha implementado un **sistema completo de geolocalización y carga dinámica de trabajadores** que:

1. **Obtiene la ubicación del usuario** mediante `navigator.geolocation.getCurrentPosition()`
2. **Consulta trabajadores cercanos** del backend con filtro geográfico (radio de 50 km)
3. **Renderiza tarjetas dinámicas** reemplazando completamente los datos estáticos
4. **Pinta marcadores en Leaflet** con la ubicación exacta de cada profesional
5. **Maneja errores gracefully** con mensajes amigables al usuario

---

## 🔧 Cambios Realizados

### Backend

#### 1. Actualización: `backend/src/routes/workers.routes.js`

**Nuevo parámetro geográfico en GET /api/workers:**

```javascript
Query params:
- lat (float): Latitud del usuario
- lng (float): Longitud del usuario
- distance (number, default: 50000): Radio en metros (50 km por defecto)
- search (string): Búsqueda por nombre/especialidad/ciudad
- tag (string): Filtro por etiqueta
- limit (number, default: 20): Cantidad de resultados
- skip (number, default: 0): Paginación
```

**Algoritmo de geofiltrado:**
```javascript
Usa $expr con $sqrt y $pow para calcular distancia Euclidiana:
- Convierte metros a grados (1 grado ≈ 111 km)
- Compara distancia calculada vs máxima permitida
- Ordena por rating descendente
```

**Ejemplo de petición:**
```bash
GET /api/workers?lat=4.7&lng=-74.0&distance=50000&limit=50
```

---

### Frontend

#### 1. Nuevo Módulo: `js/modules/geolocation-workers.js`

**Flujo completo:**

```
┌─────────────────────────────────┐
│ Página cargada (DOMContentLoaded)│
└──────────────┬──────────────────┘
               │
               ▼
    ┌──────────────────────┐
    │ initGeolocationWorkers│
    └──────────┬───────────┘
               │
               ├─ Esperar Leaflet
               │
               ├─ Solicitar geolocalización
               │  (navigator.geolocation)
               │
               ├─ Si permitido: fetch /api/workers?lat=X&lng=Y
               │  Si rechazado: fetch /api/workers (genéricos)
               │
               ├─ Renderizar tarjetas en #professionals-grid
               │
               └─ Pintar marcadores en #hode-map
                  (usuario + trabajadores)
```

**Funciones principales:**

```javascript
initGeolocationWorkers()
  ├─ getUserLocation(callback)
  │  └─ navigator.geolocation.getCurrentPosition()
  │
  ├─ loadWorkers(location)
  │  └─ fetch('/api/workers?lat=...&lng=...&distance=50000')
  │
  ├─ renderWorkers(workersList)
  │  └─ Genera HTML dinámico para cada tarjeta
  │
  ├─ initMap(center)
  │  └─ Crea instancia de L.map
  │
  └─ renderMapMarkers(workersList, userLocation)
     ├─ Marcador del usuario (azul)
     └─ Marcadores de trabajadores (púrpura)
```

---

## 📍 Integración HTML

### Container de Tarjetas
```html
<div id="professionals-grid" class="professionals__grid" aria-live="polite"></div>
```
- Vacío inicialmente
- Se rellena dinámicamente con `<article class="professional-card">`
- aria-live permite lectores de pantalla detectar cambios

### Mapa Leaflet
```html
<div id="hode-map" class="map-search__map" aria-label="Mapa de profesionales"></div>
```
- Se inicializa automáticamente con centro en ubicación del usuario
- Si no hay geolocación: Bogotá por defecto (4.7, -74.0)

### Carga de Scripts
```html
<!-- Leaflet debe cargarse antes que geolocation-workers -->
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script src="js/modules/geolocation-workers.js"></script>

<!-- En script.js se llamará initGeolocationWorkers() -->
```

---

## 🎨 Estructura de Tarjeta Renderizada

```html
<article class="professional-card">
  <div class="professional-card__image">
    <!-- Avatar o inicial con gradiente -->
  </div>
  <div class="professional-card__content">
    <h3 class="professional-card__name">Nombre del Profesional</h3>
    
    <p class="professional-card__specialty">
      Especialidad · Ciudad
    </p>
    
    <div class="professional-card__tags">
      <span class="professional-card__tag">Etiqueta1</span>
      <span class="professional-card__tag">Etiqueta2</span>
    </div>
    
    <div class="professional-card__rating">
      <span class="professional-card__stars">★★★★★</span>
      <span class="professional-card__rating-text">4.9 (127 reseñas)</span>
    </div>
    
    <p>$28/h · Responde en 15 min</p>
    
    <div class="professional-card__actions">
      <button class="btn btn-primary" data-action="contact">Contactar</button>
      <button class="professional-card__profile" data-action="profile">Ver perfil</button>
    </div>
  </div>
</article>
```

---

## 🗺️ Marcadores en el Mapa

### Marcador del Usuario
- **Color**: Azul (#4361ee)
- **Icono**: Círculo con borde blanco
- **Popup**: "Tu ubicación"
- **Posición**: Centro visible del mapa

### Marcadores de Trabajadores
- **Color**: Púrpura (#7209b7)
- **Icono**: Pin de localización clásico
- **Popup**: Nombre + Especialidad + Rating
- **Interacción**: Click para ver popup con detalles

### Ajuste Automático de Zoom
```javascript
// El mapa se ajusta automáticamente para ver todos los marcadores
// + padding de 50px alrededor
map.fitBounds(group.getBounds(), { padding: [50, 50] });
```

---

## 🌐 Estados y Manejo de Errores

| Escenario | Comportamiento | Mensaje |
|-----------|---|---|
| **Cargando ubicación** | Spinner + "Obteniendo tu ubicación..." | Loading |
| **Ubicación permitida** | Fetch geofiltrado a 50 km | Success (implícito) |
| **Ubicación denegada** | Fetch genérico sin filtro | "Permiso denegado. Mostrando todos." |
| **Navegador sin geo** | Fetch genérico | "Tu navegador no soporta geolocalización." |
| **API caída** | Muestra fallback o error | "Error al cargar profesionales." |
| **Sin resultados** | Mensaje descriptivo | "No hay profesionales en tu área." |
| **Timeout (10s)** | Se reintentan con fallback | "Error de conexión." |

---

## 🧪 Testing

### 1. Test Local (Sin Base de Datos)

```bash
# Terminal 1: Backend
cd backend
npm run dev

# Terminal 2: Frontend (sirve directamente)
# Abrir en navegador: http://localhost:3000
```

### 2. Test de Geolocalización

**Opción A: Usar ubicación real (necesita HTTPS o localhost)**
```
Browser → Aceptar geolocalización → Aparecen trabajadores cercanos
```

**Opción B: Simular ubicación en DevTools**
```
F12 → Command Palette (Ctrl+Shift+P) → "Sensors: Location"
Seleccionar ciudad o ingresar coordenadas:
  Bogotá: 4.7, -74.0
  Medellín: 6.2, -75.6
  Cali: 3.4, -76.5
```

### 3. Endpoints para Testing

```bash
# Todos los trabajadores
curl http://localhost:3000/api/workers

# Geofiltrados (50 km alrededor de Bogotá)
curl "http://localhost:3000/api/workers?lat=4.7&lng=-74.0&distance=50000"

# Geofiltrados + búsqueda
curl "http://localhost:3000/api/workers?lat=4.7&lng=-74.0&distance=50000&search=web"

# Geofiltrados + etiqueta
curl "http://localhost:3000/api/workers?lat=4.7&lng=-74.0&distance=50000&tag=Web"

# Con paginación
curl "http://localhost:3000/api/workers?lat=4.7&lng=-74.0&limit=10&skip=0"
```

### 4. Verificar en DevTools Console

```javascript
// Acceder a datos globales del módulo
window.HodeGeoWorkers.getWorkers()    // Array de trabajadores cargados
window.HodeGeoWorkers.getUserLocation() // { lat, lng } del usuario
window.HodeGeoWorkers.reload()        // Recargar trabajadores
```

---

## 🔐 Seguridad

### Prevención de XSS
```javascript
// Todas las interpolaciones de usuario usan escapeHtml()
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text; // No .innerHTML
  return div.innerHTML;
}
```

### CORS y Credenciales
```javascript
fetch(url, {
  credentials: 'include', // Para cookies httpOnly de JWT
  headers: { 'Content-Type': 'application/json' }
});
```

### Validación de Datos
```javascript
// Latitud y longitud se parsean y validan
const userLat = parseFloat(lat);
const userLng = parseFloat(lng);
if (!isNaN(userLat) && !isNaN(userLng)) {
  // Solo proceder con valores válidos
}
```

---

## 📊 Modelo de Datos (MongoDB Worker)

```javascript
{
  _id: ObjectId,
  userId: ObjectId,              // Referencia a User
  name: String,                  // María González
  specialty: String,             // Desarrolladora Web
  city: String,                  // Bogotá
  latitude: Number,              // 4.7116
  longitude: Number,             // -74.0721
  tags: [String],                // ["Web", "E-commerce", "SEO"]
  rating: Number,                // 4.9
  reviewsCount: Number,          // 127
  hourlyRate: String,            // "$28/h"
  responseTime: String,          // "Responde en 15 min"
  bio: String,                   // Descripción larga
  avatar: String,                // URL a imagen
  verified: Boolean,             // true/false
  createdAt: Date,
  updatedAt: Date
}
```

---

## 🚀 Optimizaciones Implementadas

| Optimización | Implementación |
|---|---|
| **Cache de ubicación** | `maximumAge: 300000` (5 min) en geolocation |
| **Timeout de conexión** | 10 segundos en geolocalización, 15 en fetch |
| **Limit default** | 20 trabajadores (reduce carga inicial) |
| **Índices de BD** | Full-text en name/specialty/city, índice en tags |
| **Event listeners** | Attachados solo después de renderizar (no delegados) |
| **Lazy loading** | Leaflet se espera hasta estar cargado antes de iniciar |

---

## 📱 Compatibilidad

| Navegador | Geolocalización | Leaflet | Status |
|---|---|---|---|
| Chrome 90+ | ✓ | ✓ | ✓ Completo |
| Firefox 88+ | ✓ | ✓ | ✓ Completo |
| Safari 14+ | ✓ | ✓ | ✓ Completo |
| Edge 90+ | ✓ | ✓ | ✓ Completo |
| IE 11 | ✗ | ~ | ⚠️ Fallback a ubicación general |
| Mobile iOS | ✓ | ✓ | ✓ Completo |
| Mobile Android | ✓ | ✓ | ✓ Completo |

---

## 🎯 Próximas Fases

### Fase 2: Búsqueda y Filtros Avanzados
- [ ] Búsqueda en tiempo real sin recargar
- [ ] Filtros por rating, tarifa, tiempo de respuesta
- [ ] Búsqueda por texto con autocomplete

### Fase 3: Persistencia de Datos
- [ ] Caché en localStorage
- [ ] Historial de búsquedas
- [ ] Trabajadores favoritos

### Fase 4: Real-time Updates
- [ ] WebSocket para cambios de estado
- [ ] Notificaciones de nuevo profesional cerca
- [ ] Actualización de rating en tiempo real

### Fase 5: Oferta Mejorada
- [ ] Sistema de reservas/citas
- [ ] Mensajería integrada
- [ ] Pagos en línea

---

## 📚 Archivos Modificados

```
✓ backend/src/routes/workers.routes.js      (geofiltrado agregado)
✓ backend/src/models/Worker.js              (sin cambios, ya tiene lat/lng)
✓ js/modules/geolocation-workers.js         (NUEVO - módulo principal)
✓ js/modules/workers.js                     (compatibilidad mejorada)
✓ js/script.js                              (initGeolocationWorkers() agregado)
✓ index.html                                (script agregado)
```

---

## 🔗 Referencias

- **Geolocation API**: https://developer.mozilla.org/en-US/docs/Web/API/Geolocation_API
- **Leaflet JS**: https://leafletjs.com/
- **MongoDB Geofiltrado**: https://docs.mongodb.com/manual/geospatial-queries/
- **Fetch API**: https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API

---

**Desarrollado por**: GitHub Copilot (Fullstack Senior)  
**Fecha de implementación**: Junio 1, 2026  
**Versión**: 1.0.0
