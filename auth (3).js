import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { supabase } from '../lib/supabase.js';
import { HttpError } from '../lib/http.js';
import { DUMMY_HASH, hashPassword, verifyPassword, randomToken, sha256 } from '../lib/security.js';
import { registerSchema, loginSchema, forgotSchema, resetSchema } from '../lib/schemas.js';
import {
  PUBLIC_USER_FIELDS,
  SESSION_COOKIE,
  cookieOptions,
  startSession,
  recordLogin,
  revokeSessions,
} from '../lib/auth.js';
import { requireAuth } from '../middleware/auth.js';
import { sendMail } from '../lib/mailer.js';
import { config } from '../config.js';

export const authRouter = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Trop de tentatives. Réessayez dans quelques minutes.' },
});

authRouter.post('/register', authLimiter, async (req, res) => {
  const body = registerSchema.parse(req.body ?? {});

  const { data: user, error } = await supabase
    .from('profiles')
    .insert({
      email: body.email,
      pseudonym: body.pseudonym,
      password_hash: await hashPassword(body.password),
    })
    .select(PUBLIC_USER_FIELDS)
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new HttpError(409, 'Cet e-mail ou ce pseudonyme est déjà utilisé.');
    }
    throw error;
  }

  await startSession(req, res, user.id);
  await recordLogin(req, user.id, true);
  res.status(201).json({ user });
});

authRouter.post('/login', authLimiter, async (req, res) => {
  const { email, password } = loginSchema.parse(req.body ?? {});

  const { data: account, error } = await supabase
    .from('profiles')
    .select('id, password_hash, is_active')
    .eq('email', email)
    .maybeSingle();
  if (error) throw error;

  // Vérification systématique du hash : temps de réponse identique que le compte existe ou non.
  const valid = await verifyPassword(password, account?.password_hash ?? DUMMY_HASH);
  if (!account || !valid) {
    if (account) await recordLogin(req, account.id, false);
    throw new HttpError(401, 'E-mail ou mot de passe incorrect.');
  }
  if (!account.is_active) {
    throw new HttpError(403, 'Ce compte a été désactivé. Contactez un administrateur.');
  }

  await startSession(req, res, account.id);
  await recordLogin(req, account.id, true);

  const { data: user, error: userError } = await supabase
    .from('profiles')
    .select(PUBLIC_USER_FIELDS)
    .eq('id', account.id)
    .single();
  if (userError) throw userError;

  res.json({ user });
});

authRouter.post('/logout', async (req, res) => {
  const token = req.cookies?.[SESSION_COOKIE];
  if (token) {
    const { error } = await supabase
      .from('sessions')
      .update({ revoked_at: new Date().toISOString() })
      .eq('token_hash', sha256(token));
    if (error) throw error;
  }
  res.clearCookie(SESSION_COOKIE, cookieOptions());
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

authRouter.post('/forgot', authLimiter, async (req, res) => {
  const { email } = forgotSchema.parse(req.body ?? {});

  const { data: account, error } = await supabase
    .from('profiles')
    .select('id, email, is_active')
    .eq('email', email)
    .maybeSingle();
  if (error) throw error;

  // Réponse identique qu'un compte existe ou non (pas d'énumération d'e-mails).
  if (account?.is_active) {
    const token = randomToken();
    const { error: insertError } = await supabase.from('password_resets').insert({
      user_id: account.id,
      token_hash: sha256(token),
      expires_at: new Date(Date.now() + config.resetMinutes * 60 * 1000).toISOString(),
    });
    if (insertError) throw insertError;

    const link = `${config.appUrl}/reset-password?token=${token}`;
    await sendMail({
      to: account.email,
      subject: 'CASHGEN - Réinitialisation du mot de passe',
      text:
        `Bonjour,\n\nPour choisir un nouveau mot de passe, ouvrez ce lien (valable ${config.resetMinutes} minutes) :\n${link}\n\n` +
        `Si vous n'êtes pas à l'origine de cette demande, ignorez simplement cet e-mail.`,
    });
  }

  res.json({
    message: 'Si un compte existe pour cette adresse, un e-mail de réinitialisation vient d’être envoyé.',
  });
});

authRouter.post('/reset', authLimiter, async (req, res) => {
  const { token, password } = resetSchema.parse(req.body ?? {});

  const { data: reset, error } = await supabase
    .from('password_resets')
    .select('id, user_id, expires_at, used_at')
    .eq('token_hash', sha256(token))
    .maybeSingle();
  if (error) throw error;

  if (!reset || reset.used_at || new Date(reset.expires_at) <= new Date()) {
    throw new HttpError(400, 'Lien invalide ou expiré. Refaites une demande de réinitialisation.');
  }

  const { error: updateError } = await supabase
    .from('profiles')
    .update({ password_hash: await hashPassword(password) })
    .eq('id', reset.user_id);
  if (updateError) throw updateError;

  const { error: usedError } = await supabase
    .from('password_resets')
    .update({ used_at: new Date().toISOString() })
    .eq('id', reset.id);
  if (usedError) throw usedError;

  await revokeSessions(reset.user_id);
  res.json({ message: 'Mot de passe modifié. Vous pouvez maintenant vous connecter.' });
});
