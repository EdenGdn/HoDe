import mongoose from 'mongoose';

const workerSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true
  },
  name: {
    type: String,
    required: true,
    trim: true,
    minlength: 2,
    maxlength: 100
  },
  specialty: {
    type: String,
    required: true,
    trim: true,
    maxlength: 80
  },
  city: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100
  },
  bio: {
    type: String,
    maxlength: 500,
    default: 'Profesional verificado en HoDe.'
  },
  tags: {
    type: [String],
    default: [],
    validate: {
      validator: function(v) { return Array.isArray(v) && v.length <= 10; },
      message: 'Máximo 10 etiquetas permitidas'
    }
  },
  rating: {
    type: Number,
    default: 5.0,
    min: 0,
    max: 5
  },
  reviewsCount: {
    type: Number,
    default: 0,
    min: 0
  },
  hourlyRate: {
    type: String,
    default: '$20/h'
  },
  responseTime: {
    type: String,
    default: 'Responde en 30 min'
  },
  latitude: {
    type: Number,
    default: 0
  },
  longitude: {
    type: Number,
    default: 0
  },
  avatar: {
    type: String,
    default: ''
  },
  verified: {
    type: Boolean,
    default: false
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// Índices para búsquedas rápidas
workerSchema.index({ specialty: 'text', city: 'text', name: 'text', bio: 'text' });
workerSchema.index({ tags: 1 });
workerSchema.index({ userId: 1 });
workerSchema.index({ verified: 1 });

// Índice geoespacial para queries de proximidad (opcional - si usas $near)
// Nota: El endpoint actual usa cálculo manual de distancia Euclidiana
// Si quieres usar MongoDB's $near operator, descomentar y cambiar a GeoJSON:
// workerSchema.index({ 'location': '2dsphere' });
// Y cambiar los campos a: location: { type: 'Point', coordinates: [lng, lat] }

// Método para actualizar timestamp
workerSchema.pre('save', function(next) {
  this.updatedAt = new Date();
  next();
});

const Worker = mongoose.model('Worker', workerSchema);

export default Worker;
