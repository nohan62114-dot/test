import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  APP_URL: z.string().url().default('http://localhost:3000'),
  SUPABASE_URL: z.string().url('SUPABASE_URL doit être une URL valide.'),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20, 'SUPABASE_SERVICE_ROLE_KEY est requise.'),
  COOKIE_SECURE: z.enum(['true', 'false']).optional(),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().default(587),
  SMTP_SECURE: z.enum(['true', 'false']).optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().default('CASHGEN <no-reply@cashgen.local>'),
});

// Les variables vides (ex. "SMTP_HOST=") sont traitées comme absentes.
const cleaned = Object.fromEntries(
  Object.entries(process.env).map(([key, value]) => [key, value === '' ? undefined : value]),
);

const parsed = envSchema.safeParse(cleaned);
if (!parsed.success) {
  console.error('Configuration invalide. Vérifiez vos variables d\'environnement :');
  for (const issue of parsed.error.issues) {
    console.error(` - ${issue.path.join('.')} : ${issue.message}`);
  }
  process.exit(1);
}

const env = parsed.data;

export const config = Object.freeze({
  isProd: env.NODE_ENV === 'production',
  port: Number(process.env.PORT) || 3000,
  appUrl: env.APP_URL.replace(/\/$/, ''),
  supabaseUrl: env.SUPABASE_URL,
  supabaseServiceKey: env.SUPABASE_SERVICE_ROLE_KEY,
  cookieSecure: env.COOKIE_SECURE ? env.COOKIE_SECURE === 'true' : env.NODE_ENV === 'production',
  sessionDays: 7,
  resetMinutes: 30,
  smtp: {
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE === 'true' || env.SMTP_PORT === 465,
    user: env.SMTP_USER,
    pass: env.SMTP_PASS,
    from: env.SMTP_FROM,
  },
});
