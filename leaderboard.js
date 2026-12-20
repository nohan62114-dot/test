import { Router } from 'express';
import { supabase } from '../lib/supabase.js';
import { paginationSchema } from '../lib/schemas.js';
import { rangeFor, pageMeta } from '../lib/pagination.js';
import { requireAuth } from '../middleware/auth.js';

export const leaderboardRouter = Router();

leaderboardRouter.get('/', requireAuth, async (req, res) => {
  const { page, pageSize } = paginationSchema.parse(req.query);
  const { from, to } = rangeFor(page, pageSize);

  const [rankingRes, aboveRes] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, pseudonym, points_balance', { count: 'exact' })
      .eq('is_active', true)
      .order('points_balance', { ascending: false })
      .order('created_at', { ascending: true })
      .range(from, to),
    supabase
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('is_active', true)
      .gt('points_balance', req.user.points_balance),
  ]);
  if (rankingRes.error) throw rankingRes.error;
  if (aboveRes.error) throw aboveRes.error;

  res.json({
    items: rankingRes.data.map((row, index) => ({
      rank: from + index + 1,
      pseudonym: row.pseudonym,
      points: row.points_balance,
      isMe: row.id === req.user.id,
    })),
    ...pageMeta(page, pageSize, rankingRes.count),
    me: {
      rank: (aboveRes.count ?? 0) + 1,
      points: req.user.points_balance,
    },
  });
});
