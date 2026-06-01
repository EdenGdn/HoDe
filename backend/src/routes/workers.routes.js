import { Router } from 'express';
import Worker from '../models/Worker.js';
import User from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/**
 * GET /api/workers
 * Listado público de trabajadores verificados
 * Query params: search, tag, lat, lng, distance (en metros), limit, skip
 * 
 * Ejemplos:
 * - GET /api/workers → todos los trabajadores
 * - GET /api/workers?search=web → búsqueda por texto
 * - GET /api/workers?lat=4.7&lng=-74.0&distance=50000 → geofiltrado (50 km)
 * - GET /api/workers?lat=4.7&lng=-74.0&distance=50000&tag=Web → geofiltrado + etiqueta
 */
router.get('/', asyncHandler(async (req, res) => {
  const { search = '', tag = '', lat, lng, distance = 50000, limit = 20, skip = 0 } = req.query;
  
  const query = { verified: true };
  
  // Búsqueda por texto
  if (search && search.trim()) {
    query.$or = [
      { name: { $regex: search, $options: 'i' } },
      { specialty: { $regex: search, $options: 'i' } },
      { city: { $regex: search, $options: 'i' } },
      { bio: { $regex: search, $options: 'i' } }
    ];
  }
  
  // Filtro por etiqueta
  if (tag && tag.trim() && tag !== 'Todos') {
    query.tags = tag;
  }

  // Geofiltrado por proximidad (requiere lat y lng)
  if (lat && lng) {
    const userLat = parseFloat(lat);
    const userLng = parseFloat(lng);
    const maxDistance = parseInt(distance) || 50000;

    if (!isNaN(userLat) && !isNaN(userLng)) {
      query.$expr = {
        $lte: [
          {
            $sqrt: {
              $add: [
                { $pow: [{ $subtract: ['$latitude', userLat] }, 2] },
                { $pow: [{ $subtract: ['$longitude', userLng] }, 2] }
              ]
            }
          },
          // Conversión aproximada: 1 grado ≈ 111 km
          maxDistance / 111000
        ]
      };
    }
  }

  const workers = await Worker
    .find(query)
    .select('-userId')
    .limit(parseInt(limit) || 20)
    .skip(parseInt(skip) || 0)
    .sort({ rating: -1, reviewsCount: -1 });

  return res.json(workers);
}));

/**
 * GET /api/workers/:id
 * Obtener detalles de un trabajador específico
 */
router.get('/:id', asyncHandler(async (req, res) => {
  const worker = await Worker.findById(req.params.id).select('-userId');
  
  if (!worker) {
    return res.status(404).json({ message: 'Profesional no encontrado.' });
  }
  
  return res.json(worker);
}));

/**
 * GET /api/workers/me/profile
 * Obtener el perfil del trabajador autenticado
 * Requiere: autenticación y perfil de trabajador
 */
router.get('/me/profile', requireAuth, asyncHandler(async (req, res) => {
  const worker = await Worker.findOne({ userId: req.user.sub });
  
  if (!worker) {
    return res.status(404).json({ message: 'Perfil de profesional no encontrado.' });
  }
  
  return res.json(worker);
}));

/**
 * POST /api/workers/me/create
 * Crear o actualizar el perfil de trabajador del usuario autenticado
 * Requiere: autenticación
 */
router.post('/me/create', requireAuth, asyncHandler(async (req, res) => {
  const { name, specialty, city, bio, tags, hourlyRate, responseTime, latitude, longitude } = req.body;

  if (!name || !specialty || !city) {
    return res.status(400).json({
      message: 'Los campos name, specialty y city son requeridos.'
    });
  }

  let worker = await Worker.findOne({ userId: req.user.sub });

  if (worker) {
    // Actualizar
    worker.name = name;
    worker.specialty = specialty;
    worker.city = city;
    worker.bio = bio || worker.bio;
    worker.tags = tags || worker.tags;
    worker.hourlyRate = hourlyRate || worker.hourlyRate;
    worker.responseTime = responseTime || worker.responseTime;
    worker.latitude = latitude || worker.latitude;
    worker.longitude = longitude || worker.longitude;
  } else {
    // Crear
    worker = new Worker({
      userId: req.user.sub,
      name,
      specialty,
      city,
      bio: bio || 'Profesional verificado en HoDe.',
      tags: tags || [],
      hourlyRate: hourlyRate || '$20/h',
      responseTime: responseTime || 'Responde en 30 min',
      latitude: latitude || 0,
      longitude: longitude || 0,
      verified: false
    });
  }

  await worker.save();
  return res.status(worker ? 200 : 201).json(worker);
}));

/**
 * PATCH /api/workers/me/profile
 * Actualizar el perfil del trabajador autenticado
 * Requiere: autenticación
 */
router.patch('/me/profile', requireAuth, asyncHandler(async (req, res) => {
  const { name, specialty, city, bio, tags, hourlyRate, responseTime, latitude, longitude } = req.body;

  const worker = await Worker.findOne({ userId: req.user.sub });

  if (!worker) {
    return res.status(404).json({ message: 'Perfil de profesional no encontrado.' });
  }

  if (name) worker.name = name;
  if (specialty) worker.specialty = specialty;
  if (city) worker.city = city;
  if (bio) worker.bio = bio;
  if (tags) worker.tags = tags;
  if (hourlyRate) worker.hourlyRate = hourlyRate;
  if (responseTime) worker.responseTime = responseTime;
  if (latitude !== undefined) worker.latitude = latitude;
  if (longitude !== undefined) worker.longitude = longitude;

  await worker.save();
  return res.json(worker);
}));

export default router;

