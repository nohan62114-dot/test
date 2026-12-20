import { ZodError } from 'zod';
import { HttpError } from '../lib/http.js';

export function notFound(_req, res) {
  res.status(404).json({ error: 'Route introuvable.' });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  if (err instanceof ZodError) {
    return res.status(400).json({ error: err.issues[0]?.message ?? 'Données invalides.' });
  }
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Corps de requête JSON invalide.' });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Requête trop volumineuse.' });
  }

  console.error('[erreur]', req.method, req.originalUrl, err?.message ?? err);
  return res.status(500).json({ error: 'Erreur interne du serveur.' });
}
