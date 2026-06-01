import User from '../models/User.js';
import Worker from '../models/Worker.js';
import { signAccessToken, signRefreshToken } from '../lib/jwt.js';
import { env } from '../config/env.js';

/**
 * Establece la cookie httpOnly con el refresh token
 * @param {Object} res - Objeto de respuesta Express
 * @param {string} token - Token JWT a guardar
 */
function setRefreshCookie(res, token) {
  res.cookie('hode_refresh_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production',
    path: '/api/auth/refresh',
    maxAge: 7 * 24 * 60 * 60 * 1000 // 7 días
  });
}

/**
 * POST /api/auth/register
 * Crea un nuevo usuario con autenticación JWT
 * @param {Object} req - Request con body { username, email, password, role? }
 * @param {Object} res - Response
 */
export async function register(req, res) {
  try {
    const { username, email, password, role } = req.body;

    // Validación de campos requeridos
    if (!username || !email || !password) {
      return res.status(400).json({
        message: 'Los campos username, email y password son requeridos.'
      });
    }

    // Validar role (si se proporciona)
    const allowedRoles = ['admin', 'worker', 'user'];
    const finalRole = (role && allowedRoles.includes(role)) ? role : 'user';

    // Verificar si el email ya existe
    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      return res.status(409).json({
        message: 'El correo ya está registrado.'
      });
    }

    // Crear nuevo usuario (la contraseña se encripta automáticamente en el middleware pre-save)
    const user = await User.create({
      username: username.trim(),
      email: email.toLowerCase().trim(),
      password,
      role: finalRole
    });

    // Si es trabajador, crear perfil skeleton automáticamente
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
          verified: false
        });
        console.log(`✓ Worker skeleton creado para userId: ${user._id}`);
      } catch (error) {
        console.warn(`⚠️ Error creando Worker skeleton: ${error.message}`);
        // No fallar si hay error creando Worker, el usuario se registró correctamente
      }
    }

    // Generar tokens JWT
    const payload = {
      sub: user._id,
      email: user.email,
      role: user.role,
      name: user.username
    };
    const accessToken = signAccessToken(payload);
    const refreshToken = signRefreshToken({ sub: user._id });

    // Guardar refresh token en cookie httpOnly
    setRefreshCookie(res, refreshToken);

    return res.status(201).json({
      message: 'Usuario registrado exitosamente.',
      accessToken,
      user: user.toJSON()
    });
  } catch (error) {
    console.error('Error en register:', error.message);
    return res.status(500).json({
      message: 'Error al registrar usuario: ' + error.message
    });
  }
}

/**
 * POST /api/auth/login
 * Autentica un usuario y devuelve tokens JWT
 * @param {Object} req - Request con body { email, password }
 * @param {Object} res - Response
 */
export async function login(req, res) {
  try {
    const { email, password } = req.body;

    // Validación de campos requeridos
    if (!email || !password) {
      return res.status(400).json({
        message: 'Los campos email y password son requeridos.'
      });
    }

    // Buscar usuario por email
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(401).json({
        message: 'Credenciales inválidas.'
      });
    }

    // Comparar contraseña usando el método del schema
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({
        message: 'Credenciales inválidas.'
      });
    }

    // Generar tokens JWT
    const payload = {
      sub: user._id,
      email: user.email,
      role: user.role,
      name: user.username
    };
    const accessToken = signAccessToken(payload);
    const refreshToken = signRefreshToken({ sub: user._id });

    // Guardar refresh token en cookie httpOnly
    setRefreshCookie(res, refreshToken);

    return res.json({
      message: 'Inicio de sesión exitoso.',
      accessToken,
      user: user.toJSON()
    });
  } catch (error) {
    console.error('Error en login:', error.message);
    return res.status(500).json({
      message: 'Error al iniciar sesión: ' + error.message
    });
  }
}
