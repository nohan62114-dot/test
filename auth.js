import { config } from '../config.js';
import { supabase } from './supabase.js';
import { randomToken, sha256 } from './security.js';

export const SESSION_COOKIE = 'cashgen_session';
export const PUBLIC_USER_FIELDS =
  'id, email, pseudonym, role, points_balance, is_active, created_at, last_login_at';

const SESSION_MAX_AGE = config.sessionDays * 24 * 60 * 60 * 1000;

export const cookieOptions = () => ({
  httpOnly: true,
  secure: config.cookieSecure,
  sameSite: 'lax',
  path: '/',
});

export async function startSession(req, res, userId) {
  const token = randomToken();
  const { error } = await supabase.from('sessions').insert({
    user_id: userId,
    token_hash: sha256(token),
    ip: req.ip ?? null,
    user_agent: (req.get('user-agent') ?? '').slice(0, 255),
    expires_at: new Date(Date.now() + SESSION_MAX_AGE).toISOString(),
  });
  if (error) throw error;

  res.cookie(SESSION_COOKIE, token, { ...cookieOptions(), maxAge: SESSION_MAX_AGE });

  const { error: updateError } = await supabase
    .from('profiles')
    .update({ last_login_at: new Date().toISOString() })
    .eq('id', userId);
  if (updateError) throw updateError;
}

export async function recordLogin(req, userId, success) {
  const { error } = await supabase.from('login_history').insert({
    user_id: userId,
    success,
    ip: req.ip ?? null,
    user_agent: (req.get('user-agent') ?? '').slice(0, 255),
  });
  if (error) throw error;
}

export async function revokeSessions(userId, exceptTokenHash = null) {
  let query = supabase
    .from('sessions')
    .update({ revoked_at: new Date().toISOString() })
    .eq('user_id', userId)
    .is('revoked_at', null);
  if (exceptTokenHash) query = query.neq('token_hash', exceptTokenHash);
  const { error } = await query;
  if (error) throw error;
}
