import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

const BCRYPT_ROUNDS = 12;

export const hashPassword = (password) => bcrypt.hash(password, BCRYPT_ROUNDS);
export const verifyPassword = (password, hash) => bcrypt.compare(password, hash);

// Utilisé pour garder un temps de réponse constant quand l'e-mail n'existe pas.
export const DUMMY_HASH = bcrypt.hashSync('cashgen-dummy-password', BCRYPT_ROUNDS);

export const randomToken = () => crypto.randomBytes(32).toString('base64url');
export const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');
