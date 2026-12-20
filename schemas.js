import { z } from 'zod';

const isHttpUrl = (value) => /^https?:\/\//i.test(value);

const pseudonym = z
  .string({ error: 'Pseudonyme requis.' })
  .trim()
  .regex(/^[A-Za-z0-9_]{3,20}$/, 'Pseudonyme : 3 à 20 caractères (lettres, chiffres ou _).');

const email = z
  .string({ error: 'E-mail requis.' })
  .trim()
  .toLowerCase()
  .email('Adresse e-mail invalide.')
  .max(254);

const password = z
  .string({ error: 'Mot de passe requis.' })
  .min(10, 'Le mot de passe doit contenir au moins 10 caractères.')
  .max(128, 'Mot de passe trop long.')
  .regex(/[A-Za-z]/, 'Le mot de passe doit contenir au moins une lettre.')
  .regex(/\d/, 'Le mot de passe doit contenir au moins un chiffre.');

const optionalUrl = z
  .union([z.string().trim().url().refine(isHttpUrl, 'URL http(s) requise.'), z.literal(''), z.null()])
  .optional()
  .transform((value) => (value ? value : null));

export const registerSchema = z.object({ email, pseudonym, password });
export const loginSchema = z.object({
  email,
  password: z.string({ error: 'Mot de passe requis.' }).min(1, 'Mot de passe requis.').max(128),
});
export const forgotSchema = z.object({ email });
export const resetSchema = z.object({
  token: z.string({ error: 'Lien incomplet.' }).min(20, 'Lien invalide.').max(200, 'Lien invalide.'),
  password,
});
export const profileSchema = z.object({ pseudonym });
export const passwordChangeSchema = z.object({
  current_password: z.string().min(1, 'Mot de passe actuel requis.').max(128),
  new_password: password,
});

export const uuidSchema = z.string().uuid('Identifiant invalide.');

export const paginationSchema = z.object({
  page: z.coerce.number().int('Page invalide.').min(1, 'Page invalide.').max(10000, 'Page invalide.').default(1),
  pageSize: z.coerce.number().int('Taille de page invalide.').min(1, 'Taille de page invalide.').max(50, 'Taille de page invalide.').default(10),
});

// Recherche limitée à des caractères sûrs (protection contre l'injection dans les filtres).
export const searchSchema = z
  .string()
  .trim()
  .max(60)
  .regex(/^[\w@.\- ]*$/, 'Caractères de recherche non autorisés.')
  .default('');

export const activeSchema = z.object({ is_active: z.boolean({ error: 'Statut requis.' }) });

export const missionSchema = z.object({
  title: z.string().trim().min(3, 'Titre : 3 caractères minimum.').max(120, 'Titre : 120 caractères maximum.'),
  description: z.string().trim().max(2000, 'Description : 2000 caractères maximum.').default(''),
  image_url: z
    .string({ error: 'Image requise.' })
    .trim()
    .url('URL d’image invalide.')
    .refine(isHttpUrl, 'URL d’image http(s) requise.'),
  action_url: optionalUrl,
  reward_points: z.coerce
    .number({ error: 'Récompense : nombre de points requis.' })
    .int('Récompense : nombre entier requis.')
    .min(1, 'Récompense : minimum 1 point.')
    .max(100000, 'Récompense : maximum 100 000 points.'),
  required_seconds: z.coerce
    .number({ error: 'Délai : nombre de secondes requis.' })
    .int('Délai : nombre entier requis.')
    .min(0, 'Délai : valeur négative interdite.')
    .max(86400, 'Délai : maximum 24 heures.')
    .default(30),
  is_active: z.boolean().default(true),
});
