import bcrypt from 'bcryptjs';

export async function hashPassword(value) {
  return bcrypt.hash(value, 10);
}

export async function comparePassword(value, hash) {
  return bcrypt.compare(value, hash);
}

/* Hash válido de relleno: iguala el tiempo de respuesta cuando el correo no existe. */
export const DUMMY_HASH = bcrypt.hashSync('hode-dummy-password', 10);
