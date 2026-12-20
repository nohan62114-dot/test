import { Router } from 'express';
import { supabase } from '../lib/supabase.js';
import { HttpError } from '../lib/http.js';
import { uuidSchema } from '../lib/schemas.js';
import { requireAuth } from '../middleware/auth.js';

export const missionsRouter = Router();
missionsRouter.use(requireAuth);

const MISSION_ERRORS = {
  MISSION_UNAVAILABLE: [404, 'Cette mission est introuvable ou désactivée.'],
  MISSION_NOT_STARTED: [400, 'Commencez la mission avant de la valider.'],
  MISSION_ALREADY_COMPLETED: [409, 'Cette mission a déjà été validée : une seule validation est autorisée.'],
};

// Traduit les erreurs levées par la fonction SQL complete_mission.
function toHttpError(error) {
  if (error?.message === 'MISSION_TOO_EARLY') {
    const seconds = error.hint || 'quelques';
    return new HttpError(400, `Mission pas encore validable : patientez encore ${seconds} seconde(s).`);
  }
  const mapped = MISSION_ERRORS[error?.message];
  return mapped ? new HttpError(mapped[0], mapped[1]) : error;
}

function withProgress(mission, completion) {
  if (!completion) return { ...mission, progress: null };
  const availableAt =
    completion.status === 'in_progress'
      ? new Date(new Date(completion.started_at).getTime() + mission.required_seconds * 1000).toISOString()
      : null;
  return {
    ...mission,
    progress: {
      status: completion.status,
      started_at: completion.started_at,
      completed_at: completion.completed_at,
      available_at: availableAt,
    },
  };
}

missionsRouter.get('/', async (req, res) => {
  const [missionsRes, completionsRes] = await Promise.all([
    supabase
      .from('missions')
      .select('id, title, description, image_url, action_url, reward_points, required_seconds')
      .eq('is_active', true)
      .order('created_at', { ascending: false }),
    supabase
      .from('mission_completions')
      .select('mission_id, status, started_at, completed_at')
      .eq('user_id', req.user.id),
  ]);
  if (missionsRes.error) throw missionsRes.error;
  if (completionsRes.error) throw completionsRes.error;

  const byMission = new Map(completionsRes.data.map((c) => [c.mission_id, c]));
  res.json({
    missions: missionsRes.data.map((mission) => withProgress(mission, byMission.get(mission.id))),
  });
});

missionsRouter.get('/history', async (req, res) => {
  const { data, error } = await supabase
    .from('mission_completions')
    .select('id, completed_at, reward_points, mission:missions(id, title, image_url)')
    .eq('user_id', req.user.id)
    .eq('status', 'completed')
    .order('completed_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  res.json({ history: data });
});

missionsRouter.post('/:id/start', async (req, res) => {
  const missionId = uuidSchema.parse(req.params.id);

  const { data: mission, error: missionError } = await supabase
    .from('missions')
    .select('id, is_active')
    .eq('id', missionId)
    .maybeSingle();
  if (missionError) throw missionError;
  if (!mission?.is_active) throw new HttpError(404, 'Mission introuvable ou indisponible.');

  const { data: existing, error: existingError } = await supabase
    .from('mission_completions')
    .select('status, started_at, completed_at')
    .eq('user_id', req.user.id)
    .eq('mission_id', missionId)
    .maybeSingle();
  if (existingError) throw existingError;

  if (existing?.status === 'completed') throw new HttpError(409, 'Mission déjà validée.');
  if (existing) return res.json({ progress: existing });

  const { data: created, error: insertError } = await supabase
    .from('mission_completions')
    .insert({ user_id: req.user.id, mission_id: missionId, status: 'in_progress' })
    .select('status, started_at, completed_at')
    .single();

  if (insertError) {
    // Démarrage concurrent : la contrainte d'unicité protège, on renvoie l'état existant.
    if (insertError.code === '23505') {
      throw new HttpError(409, 'Cette mission est déjà en cours.');
    }
    throw insertError;
  }
  res.status(201).json({ progress: created });
});

missionsRouter.post('/:id/complete', async (req, res) => {
  const missionId = uuidSchema.parse(req.params.id);

  const { data, error } = await supabase.rpc('complete_mission', {
    p_user_id: req.user.id,
    p_mission_id: missionId,
  });
  if (error) throw toHttpError(error);

  res.json({
    reward_points: data.reward_points,
    balance: data.balance,
    completed_at: data.completed_at,
  });
});
