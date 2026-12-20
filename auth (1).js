import { supabase } from '../lib/supabase.js';
import { HttpError } from '../lib/http.js';
import { PUBLIC_USER_FIELDS, SESSION_COOKIE } from '../lib/auth.js';
import { sha256 } from '../lib/security.js';

export async function requireAuth(req, res, next) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (!token) throw new HttpError(401, 'Connexion requise.');

  const tokenHash = sha256(token);
  const { data: session, error: sessionError } = await supabase
    .from('sessions')
    .select('id, user_id, expires_at, revoked_at')
    .eq('token_hash', tokenHash)
    .maybeSingle();
  if (sessionError) throw sessionError;

  if (!session || session.revoked_at || new Date(session.expires_at) <= new Date()) {
    throw new HttpError(401, 'Votre session a expiré. Reconnectez-vous.');
  }

  const { data: user, error: userError } = await supabase
    .from('profiles')
    .select(PUBLIC_USER_FIELDS)
    .eq('id', session.user_id)
    .maybeSingle();
  if (userError) throw userError;
  if (!user) throw new HttpError(401, 'Compte introuvable.');
  if (!user.is_active) throw new HttpError(403, 'Ce compte est désactivé.');

  req.user = user;
  req.sessionTokenHash = tokenHash;
  next();
}

export function requireAdmin(req, _res, next) {
  if (req.user?.role !== 'admin') {
    throw new HttpError(403, 'Accès réservé aux administrateurs.');
  }
  next();
}
