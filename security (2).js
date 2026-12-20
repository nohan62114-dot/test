import { config } from '../config.js';
import { HttpError } from '../lib/http.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// Protection CSRF : un formulaire HTML cross-site ne peut pas envoyer de JSON
// sans preflight CORS, et l'origine de la requête doit correspondre au site.
export function csrfGuard(req, _res, next) {
  if (SAFE_METHODS.has(req.method)) return next();

  if (req.get('sec-fetch-site') === 'cross-site') {
    throw new HttpError(403, 'Requête cross-site refusée.');
  }

  const origin = req.get('origin');
  if (origin) {
    const allowed = new Set([config.appUrl, `${req.protocol}://${req.get('host')}`]);
    if (!allowed.has(origin)) {
      throw new HttpError(403, 'Origine de la requête non autorisée.');
    }
  }

  if (!req.is('application/json')) {
    throw new HttpError(415, 'Content-Type application/json requis.');
  }
  next();
}
