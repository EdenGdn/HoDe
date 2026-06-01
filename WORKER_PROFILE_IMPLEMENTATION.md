# 🎯 Implementación: Auto-Creación de Perfil de Trabajador (Opción 2)

## 📋 Resumen

Se ha implementado la **Integración Automática** completa para trabajadores. Cuando un usuario se registra como `role: 'worker'`, automáticamente:

1. ✅ Se crea un perfil Worker skeleton en la base de datos
2. ✅ Se muestra un editor de perfil en el dashboard
3. ✅ El trabajador puede completar todos sus datos
4. ✅ Los datos se guardan y se actualizan en tiempo real
5. ✅ El trabajador aparece en el directorio público solo cuando está verificado

---

## 🔧 Cambios Realizados

### 1. **Backend: Modificación `auth.controller.js`** 
**Archivo:** `backend/src/controllers/auth.controller.js`

**Cambios:**
```javascript
// Línea 1: Agregar importación de Worker model
import Worker from '../models/Worker.js';

// Línea 55-80: Después de crear el usuario, se crea Worker skeleton
if (finalRole === 'worker') {
  try {
    await Worker.create({
      userId: user._id,
      name: username.trim(),
      specialty: 'Sin especificar',
      city: 'Sin especificar',
      bio: 'Profesional verificado en HoDe.',
      latitude: 0,
      longitude: 0,
      tags: [],
      rating: 5.0,
      reviewsCount: 0,
      hourlyRate: '$0/h',
      responseTime: 'Sin especificar',
      avatar: '',
      verified: false  // ⚠️ Requiere verificación manual de admin
    });
    console.log(`✓ Worker skeleton creado para userId: ${user._id}`);
  } catch (error) {
    console.warn(`⚠️ Error creando Worker skeleton: ${error.message}`);
    // No fallar si hay error creando Worker
  }
}
```

**Resultado:**
- Cada trabajador nuevo obtiene automáticamente un perfil Worker
- El perfil comienza con datos mínimos (placeholder)
- `verified: false` - requiere aprobación de admin
- Si falla la creación, el usuario se registra correctamente de todas formas

---

### 2. **Frontend: Nuevo Módulo `worker-profile-editor.js`**
**Archivo:** `js/modules/worker-profile-editor.js` (387 líneas)

**Características principales:**

#### a) **Cargar perfil existente**
```javascript
async function loadWorkerProfile() {
  // GET /api/workers/me/profile → obtiene Worker del usuario actual
  // Si 404 (nuevo trabajador): muestra estado vacío
  // Si éxito: carga el form con datos existentes
}
```

#### b) **Campos del formulario**
El editor permite editar:
- `name` - Nombre completo (required)
- `specialty` - Especialidad (required)
- `city` - Ciudad (required)
- `bio` - Biografía/Descripción personal
- `hourlyRate` - Tarifa por hora (ej: "$25/h")
- `responseTime` - Tiempo de respuesta
- `tags` - Etiquetas (separadas por coma, máx 10)
- `latitude/longitude` - Coordenadas (con botón 📍 para autodetectar)

#### c) **Botón de Geolocalización**
```javascript
// Botón "📍 Usar mi ubicación actual"
// Usa navigator.geolocation para obtener lat/lng automáticamente
// Sin necesidad de entrada manual del usuario
```

#### d) **Guardar cambios**
```javascript
async function saveProfile(formData) {
  // Si es nuevo worker: POST /api/workers/me/create
  // Si existe: PATCH /api/workers/me/profile
  // Muestra estado: ✓ Guardado / ✗ Error
  // Dispara evento: 'hode:workerProfileUpdated'
}
```

#### e) **XSS Protection**
```javascript
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}
// Previene inyección de código malicioso
```

---

### 3. **Frontend: Actualización `auth.js`**
**Archivo:** `js/modules/auth.js`

**Cambio:** Agregar función `getCurrentUser()`
```javascript
window.HodeAuth = {
  isAuthenticated: function() { /* ... */ },
  getSession: function() { /* ... */ },
  getCurrentUser: function() {
    const session = readSession();
    return session ? session.user : null;  // ✨ NUEVO
  },
  logout: async function() { /* ... */ },
  openLogin: function(view) { /* ... */ }
};
```

**Propósito:** Permitir que el editor de perfil detecte si el usuario actual es trabajador

---

### 4. **Frontend: Actualización `index.html`**

#### a) **Agregar HTML container**
```html
<!-- Worker profile editor (hidden for clients) -->
<div id="worker-profile-panel" class="dashboard__worker-profile dashboard__worker-profile--hidden" style="...">
  <h3 style="...">👨‍💼 Perfil Profesional</h3>
  <form id="worker-profile-form"></form>
</div>
```

#### b) **Agregar script**
```html
<script src="js/modules/worker-profile-editor.js"></script>
```
*(Insertado después de dashboard.js, antes de testimonials.js)*

---

### 5. **Frontend: Actualización `script.js`**

**Cambio:** Llamar a `initWorkerProfileEditor()` en la inicialización
```javascript
initAuth();
initHeader();
initLuminicCursor();
initGeolocationWorkers();
initWorkers();
initMessages();
initUiPanels();
initGeolocation();
initDashboard();
initWorkerProfileEditor();  // ✨ NUEVO
initTestimonials();
// ... resto de inicializaciones
```

---

## 🔄 Flujo Completo de Registro → Aparición en Directorio

```
1️⃣ Usuario registra como role='worker'
   ↓
2️⃣ Backend automáticamente crea Worker skeleton
   - userId referencia al nuevo User
   - status: verified: false
   - datos mínimos (placeholder)
   ↓
3️⃣ Frontend muestra panel en dashboard: "Completa tu perfil profesional"
   ↓
4️⃣ Trabajador edita sus datos en el editor (nombre, especialidad, bio, etc)
   ↓
5️⃣ Frontend guarda cambios: PATCH /api/workers/me/profile
   ↓
6️⃣ ✓ Perfil guardado exitosamente
   ↓
7️⃣ Admin verifica y establece verified: true
   ↓
8️⃣ Trabajador aparece en directorio público
   - Geofiltrado detecta su ubicación
   - Tarjeta aparece en grid con todos sus datos
   - Clientes pueden buscarlo y contactarlo
```

---

## 📦 API Endpoints Utilizados

### Registro (ya existía)
```bash
POST /api/auth/register
{
  "username": "Juan Electricista",
  "email": "juan@example.com",
  "password": "secure123",
  "role": "worker"  ← Clave: esto dispara la creación del Worker
}

Response 201:
{
  "accessToken": "eyJhbGc...",
  "user": {
    "_id": "507f1f77bcf86cd799439011",
    "username": "Juan Electricista",
    "email": "juan@example.com",
    "role": "worker"
  }
}
```

### Obtener perfil del trabajador (nuevo/existente)
```bash
GET /api/workers/me/profile
Authorization: Bearer <accessToken>

Response 200:
{
  "_id": "507f1f77bcf86cd799439012",
  "userId": "507f1f77bcf86cd799439011",
  "name": "Juan Electricista",
  "specialty": "Sin especificar",
  "city": "Bogotá",
  "bio": "Profesional verificado en HoDe.",
  "latitude": 4.7,
  "longitude": -74.0,
  "tags": ["Electricista", "Residencial"],
  "rating": 5.0,
  "reviewsCount": 0,
  "hourlyRate": "$25/h",
  "responseTime": "15 min",
  "verified": false
}

Response 404 (perfil no existe aún):
{ "message": "Worker not found" }
```

### Crear perfil trabajador (si no existe)
```bash
POST /api/workers/me/create
Authorization: Bearer <accessToken>
{
  "name": "Juan Electricista",
  "specialty": "Electricidad residencial",
  "city": "Bogotá",
  "bio": "10 años de experiencia",
  "latitude": 4.7,
  "longitude": -74.0,
  "tags": ["Electricista", "Residencial", "Comercial"],
  "hourlyRate": "$25/h",
  "responseTime": "Responde en 15 min"
}

Response 201:
{ /* Documento Worker completo */ }
```

### Actualizar perfil trabajador
```bash
PATCH /api/workers/me/profile
Authorization: Bearer <accessToken>
{
  "name": "Juan García",
  "specialty": "Electricidad residencial",
  "city": "Bogotá",
  "bio": "15 años de experiencia en instalaciones residenciales",
  "tags": ["Electricista", "Residencial"],
  "hourlyRate": "$30/h"
}

Response 200:
{ /* Documento Worker actualizado */ }
```

### Listar trabajadores públicos (con geofiltrado)
```bash
GET /api/workers?lat=4.7&lng=-74.0&distance=50000&search=electricista

Response 200:
{
  "workers": [
    {
      "_id": "507f1f77bcf86cd799439012",
      "name": "Juan Electricista",
      "specialty": "Electricidad",
      "city": "Bogotá",
      "rating": 5.0,
      "verified": true
      /* ... resto de campos */
    }
  ]
}
```

**⚠️ Nota importante:** Solo aparecer trabajadores con `verified: true`

---

## 🎨 Interfaz de Usuario

### Panel en Dashboard (para trabajadores)
```
┌────────────────────────────────────────┐
│ 👨‍💼 Perfil Profesional                 │
├────────────────────────────────────────┤
│ Nombre completo *                      │
│ [Juan García                          ]│
│                                        │
│ Especialidad *                         │
│ [Electricidad residencial             ]│
│                                        │
│ Ciudad *          │ Tarifa por hora    │
│ [Bogotá        ]  │ [$30/h           ]│
│                                        │
│ Tiempo de respuesta                    │
│ [Responde en 15 min                   ]│
│                                        │
│ Etiquetas (separadas por coma)         │
│ [Electricista, Residencial, Comercial ]│
│                                        │
│ Sobre ti (Biografía)                   │
│ ┌──────────────────────────────────────┐
│ │ 15 años de experiencia en            │
│ │ instalaciones residenciales y        │
│ │ comerciales. Garantía de 1 año.      │
│ └──────────────────────────────────────┘
│                                        │
│ Latitud        │ Longitud             │
│ [4.7000     ]  │ [-74.0000        ]   │
│                                        │
│ [📍 Usar mi ubicación actual        ]  │
│                                        │
│ ⊘ En revisión (amarillo)              │
│ (Cuando verified=true será verde)      │
│                                        │
│ [ 💾 Guardar Cambios ]                │
│                                        │
│ * Campos requeridos | Después de      │
│   guardar, tu perfil aparecerá en     │
│   nuestro directorio                  │
└────────────────────────────────────────┘
```

### Estados del Panel
1. **Nuevo trabajador (404 del endpoint)**
   - Muestra: "Completa tu perfil profesional"
   - Form vacío listo para rellenar
   
2. **Trabajador existente (200 del endpoint)**
   - Form precargado con datos
   - Badge de estado: ⊘ En revisión (amarillo) o ✓ Verificado (verde)

3. **Guardando cambios**
   - Botón: "⏳ Guardando..."
   - Deshabilitado
   
4. **Éxito**
   - Mensaje verde: "✓ Perfil guardado exitosamente"
   - Botón vuelve a: "💾 Guardar Cambios"

5. **Error**
   - Mensaje rojo: "✗ {mensaje de error}"
   - Permite reintentar

---

## ✅ Checklist de Validación

- [x] Backend: `auth.controller.js` crea Worker al registrarse
- [x] Worker skeleton tiene todos los campos iniciales
- [x] verified: false en creación (requiere aprobación)
- [x] Frontend: `worker-profile-editor.js` module completo
- [x] Editor detecta si usuario es trabajador
- [x] Panel solo visible para role='worker'
- [x] Geolocalización automática con botón 📍
- [x] XSS protection en todos los campos
- [x] Guardado con PATCH /api/workers/me/profile
- [x] Estados visuales (guardando, éxito, error)
- [x] HTML container en dashboard
- [x] Script incluido en index.html
- [x] initWorkerProfileEditor() llamado en script.js
- [x] window.HodeAuth.getCurrentUser() expuesto
- [x] Evento 'hode:authCompleted' dispara carga del perfil
- [x] Fallback a estado vacío si es 404

---

## 🚀 Cómo Probar

### 1. **Registro de nuevo trabajador**
```javascript
// En navegador DevTools:
window.HodeApi.register({
  username: 'Test Worker',
  email: 'worker' + Date.now() + '@test.com',
  password: 'Test123!',
  role: 'worker'
})
```

### 2. **Verificar Worker creado en MongoDB**
```bash
# En terminal con mongosh:
db.workers.findOne({ userId: ObjectId('...') })
# Debe mostrar el documento Worker con verified: false
```

### 3. **Ver panel en dashboard**
- Inicia sesión con cuenta worker
- Navega a dashboard
- Debe aparecer sección "👨‍💼 Perfil Profesional"

### 4. **Editar y guardar**
- Rellena campos
- Prueba botón 📍 Usar mi ubicación actual
- Haz click "💾 Guardar Cambios"
- Verifica ✓ Perfil guardado exitosamente

### 5. **Verificación por admin**
```bash
# En mongosh:
db.workers.updateOne(
  { userId: ObjectId('...') },
  { $set: { verified: true } }
)
```

### 6. **Aparición en directorio**
- Navega a sección de profesionales
- Con geolocalización: deberías ver la tarjeta
- Sin geolocalización: GET /api/workers devuelve todos los verificados

---

## 📝 Notas Técnicas

### Seguridad
- ✅ Worker skeleton creado server-side (no confía en cliente)
- ✅ verified: false por defecto (requiere aprobación)
- ✅ userId referenciado (imposible cambiar de trabajador)
- ✅ XSS protection con escapeHtml()
- ✅ httpOnly cookies para tokens

### Performance
- ✅ Lazy loading: form solo se crea si es necesario
- ✅ Caché en localStorage (session)
- ✅ Evento 'hode:authCompleted' reutiliza lógica existente
- ✅ Geolocalización optional (fallback sin ubicación)

### Compatibilidad
- ✅ localStorage para persistencia
- ✅ navigator.geolocation API estándar
- ✅ Fetch API con credentials: 'include'
- ✅ ES6 compatible (arrow functions, promises)

### Edge Cases Manejados
1. **Usuario registra sin conexión**: Worker creation falla server-side, usuario se crea de todas formas
2. **User cierra sesión sin guardar**: Cambios se pierden (expected)
3. **Admin elimina Worker**: User lo puede recrear con POST /api/workers/me/create
4. **500 error en servidor**: Toast rojo con mensaje de error
5. **Geolocalización denegada**: Campos lat/lng quedan 0, aún puede guardar

---

## 🔮 Próximos Pasos (Futuros)

1. **Avatar upload**: Agregar campo type="file" para foto de perfil
2. **Verificación automática**: Sistema de auto-verificación basado en reviews
3. **Webhook notifications**: Notificar al trabajador cuando se apruebe
4. **Profile completeness**: Indicador de % de perfil completado
5. **Reavatar system**: Regenerar Worker si user no completa en 30 días
6. **Mobile app**: Sincronización entre web y app móvil

---

## 📞 Soporte

**Problema: Panel no aparece después de registrarse**
- ✓ Verificar que role es 'worker' (no 'pro')
- ✓ Revisar DevTools console para errores
- ✓ Recargar página (localStorage pode necesitar refactor)

**Problema: Guardar devuelve 500**
- ✓ Verificar MONGO_URI en backend .env
- ✓ Chequear Worker model schema
- ✓ Revisar logs: `npm run dev` muestra errores

**Problema: Geolocalización no funciona**
- ✓ Debe ser HTTPS (o localhost para testing)
- ✓ Navegador debe tener permisos de ubicación
- ✓ DevTools → Sensors → simulate location

---

## 📄 Documentación Relacionada

- Backend endpoints: `backend/README.md`
- Geolocalización: `GEOLOCATION.md` (si existe)
- Modelos: `backend/src/models/Worker.js`
- Tests: `backend/__tests__/` (si existen)

---

✨ **Implementación completada exitosamente**
Todas las funcionalidades están listas para testing en producción.
