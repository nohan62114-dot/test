import { Router } from 'express';
import { supabase } from '../lib/supabase.js';
import { HttpError } from '../lib/http.js';
import { activeSchema, missionSchema, paginationSchema, searchSchema, uuidSchema } from '../lib/schemas.js';
import { rangeFor, pageMeta } from '../lib/pagination.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireAdmin);

async function logAdminAction(req, action, targetType, targetId, details = {}) {
  const { error } = await supabase.from('admin_logs').insert({
    admin_id: req.user.id,
    action,
    target_type: targetType,
    target_id: String(targetId),
    details,
    ip: req.ip ?? null,
  });
  if (error) throw error;
}

adminRouter.get('/stats', async (req, res) => {
  const { data, error } = await supabase.rpc('admin_stats');
  if (error) throw error;
  res.json({ stats: data });
});

adminRouter.get('/users', async (req, res) => {
  const { page, pageSize } = paginationSchema.parse(req.query);
  const search = searchSchema.parse(req.query.q);
  const { from, to } = rangeFor(page, pageSize);

  let query = supabase
    .from('profiles')
    .select('id, email, pseudonym, role, points_balance, is_active, created_at, last_login_at', {
      count: 'exact',
    });
  if (search) {
    query = query.or(`email.ilike.*${search}*,pseudonym.ilike.*${search}*`);
  }

  const { data, error, count } = await query.order('created_at', { ascending: false }).range(from, to);
  if (error) throw error;

  res.json({ items: data, ...pageMeta(page, pageSize, count) });
});

adminRouter.patch('/users/:id/status', async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const { is_active } = activeSchema.parse(req.body ?? {});
  if (id === req.user.id) {
    throw new HttpError(400, 'Vous ne pouvez pas modifier votre propre statut.');
  }

  const { data, error } = await supabase
    .from('profiles')
    .update({ is_active })
    .eq('id', id)
    .select('id, pseudonym, is_active')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, 'Utilisateur introuvable.');

  await logAdminAction(req, is_active ? 'user.activate' : 'user.deactivate', 'user', id, {
    pseudonym: data.pseudonym,
  });
  res.json({ user: data });
});

adminRouter.get('/missions', async (req, res) => {
  const { data, error } = await supabase
    .from('missions')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  res.json({ missions: data });
});

adminRouter.post('/missions', async (req, res) => {
  const body = missionSchema.parse(req.body ?? {});

  const { data, error } = await supabase
    .from('missions')
    .insert({ ...body, created_by: req.user.id })
    .select()
    .single();
  if (error) throw error;

  await logAdminAction(req, 'mission.create', 'mission', data.id, { title: data.title });
  res.status(201).json({ mission: data });
});

adminRouter.put('/missions/:id', async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const body = missionSchema.parse(req.body ?? {});

  const { data, error } = await supabase
    .from('missions')
    .update(body)
    .eq('id', id)
    .select()
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, 'Mission introuvable.');

  await logAdminAction(req, 'mission.update', 'mission', id, { title: data.title });
  res.json({ mission: data });
});

adminRouter.patch('/missions/:id/status', async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const { is_active } = activeSchema.parse(req.body ?? {});

  const { data, error } = await supabase
    .from('missions')
    .update({ is_active })
    .eq('id', id)
    .select('id, title, is_active')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, 'Mission introuvable.');

  await logAdminAction(req, is_active ? 'mission.activate' : 'mission.deactivate', 'mission', id, {
    title: data.title,
  });
  res.json({ mission: data });
});

adminRouter.get('/logs', async (req, res) => {
  const { page, pageSize } = paginationSchema.parse(req.query);
  const { from, to } = rangeFor(page, pageSize);

  const { data, error, count } = await supabase
    .from('admin_logs')
    .select('id, action, target_type, target_id, details, ip, created_at, admin:profiles(pseudonym)', {
      count: 'exact',
    })
    .order('created_at', { ascending: false })
    .range(from, to);
  if (error) throw error;

  res.json({ items: data, ...pageMeta(page, pageSize, count) });
});
