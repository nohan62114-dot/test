import { Router } from 'express';
import { supabase } from '../lib/supabase.js';
import { requireAuth } from '../middleware/auth.js';

export const dashboardRouter = Router();

dashboardRouter.get('/', requireAuth, async (req, res) => {
  const [statsRes, activityRes] = await Promise.all([
    supabase.rpc('get_user_stats', { p_user_id: req.user.id }),
    supabase
      .from('point_transactions')
      .select('id, amount, balance_after, description, created_at')
      .eq('user_id', req.user.id)
      .order('created_at', { ascending: false })
      .limit(8),
  ]);
  if (statsRes.error) throw statsRes.error;
  if (activityRes.error) throw activityRes.error;

  res.json({
    user: req.user,
    stats: statsRes.data,
    activity: activityRes.data,
  });
});
