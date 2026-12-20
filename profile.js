import { Router } from 'express';
import { supabase } from '../lib/supabase.js';
import { HttpError } from '../lib/http.js';
import { hashPassword, verifyPassword } from '../lib/security.js';
import { profileSchema, passwordChangeSchema, paginationSchema } from '../lib/schemas.js';
import { PUBLIC_USER_FIELDS, revokeSessions } from '../lib/auth.js';
import { rangeFor, pageMeta } from '../lib/pagination.js';
import { requireAuth } from '../middleware/auth.js';

export const profileRouter = Router();
profileRouter.use(requireAuth);

profileRouter.get('/', (req, res) => {
  res.json({ user: req.user });
});

profileRouter.patch('/', async (req, res) => {
  const { pseudonym } = profileSchema.parse(req.body ?? {});

  const { data, error } = await supabase
    .from('profiles')
    .update({ pseudonym })
    .eq('id', req.user.id)
    .select(PUBLIC_USER_FIELDS)
    .single();
  if (error) {
    if (error.code === '23505') throw new HttpError(409, 'Ce pseudonyme est déjà pris.');
    throw error;
  }
  res.json({ user: data });
});

profileRouter.post('/password', async (req, res) => {
  const { current_password, new_password } = passwordChangeSchema.parse(req.body ?? {});

  const { data: account, error } = await supabase
    .from('profiles')
    .select('password_hash')
    .eq('id', req.user.id)
    .single();
  if (error) throw error;

  if (!(await verifyPassword(current_password, account.password_hash))) {
    throw new HttpError(400, 'Mot de passe actuel incorrect.');
  }

  const { error: updateError } = await supabase
    .from('profiles')
    .update({ password_hash: await hashPassword(new_password) })
    .eq('id', req.user.id);
  if (updateError) throw updateError;

  // Déconnecte les autres appareils, garde la session courante.
  await revokeSessions(req.user.id, req.sessionTokenHash);
  res.json({ message: 'Mot de passe mis à jour. Les autres sessions ont été fermées.' });
});

profileRouter.get('/activity', async (req, res) => {
  const { page, pageSize } = paginationSchema.parse(req.query);
  const { from, to } = rangeFor(page, pageSize);

  const { data, error, count } = await supabase
    .from('point_transactions')
    .select('id, amount, balance_after, description, created_at', { count: 'exact' })
    .eq('user_id', req.user.id)
    .order('created_at', { ascending: false })
    .range(from, to);
  if (error) throw error;

  res.json({ items: data, ...pageMeta(page, pageSize, count) });
});

profileRouter.get('/logins', async (req, res) => {
  const { data, error } = await supabase
    .from('login_history')
    .select('id, success, ip, user_agent, created_at')
    .eq('user_id', req.user.id)
    .order('created_at', { ascending: false })
    .limit(20);
  if (error) throw error;

  res.json({ items: data });
});
