# CASHGEN

Plateforme web de **missions et de points virtuels** : inscription, missions à accomplir, classement, profil et espace d’administration.

- **Backend** : Node.js 22 + Express 5, sécurisé (sessions HttpOnly, CSRF, rate limiting, validation stricte)
- **Frontend** : React 18 + Vite + React Router, thème sombre responsive (PC, tablette, mobile)
- **Base de données** : Supabase (PostgreSQL) avec RLS, fonctions SQL atomiques pour les points
- **Hébergement** : serveur Node.js classique (Bot-Hosting.net ou équivalent), démarrage par `npm start`, port lu dans `process.env.PORT`

---

## 1. Fonctionnalités

| Domaine | Contenu |
|---|---|
| Authentification | Inscription, connexion, déconnexion, mot de passe oublié (lien valable 30 min), changement de mot de passe, historique des connexions |
| Tableau de bord | Solde de points, missions terminées / en cours, gains sur 7 jours, dernières activités |
| Missions | Titre, description, image, récompense ; « Commencer », délai obligatoire, validation serveur, historique, double validation impossible |
| Profil | Pseudonyme (modifiable), e-mail, date d’inscription, solde, historique complet des mouvements de points |
| Classement | Pseudonymes et points, pagination, position de l’utilisateur |
| Administration | Statistiques, liste et recherche des utilisateurs, activation / désactivation, création et modification des missions, activation / désactivation, journal des actions |
| Points | Modifications uniquement côté serveur et en base (fonctions SQL), historique immuable |

---

## 2. Architecture

```
cashgen/
├── package.json              # scripts : start, build, postinstall, dev
├── .env.example              # variables d’environnement documentées
├── vite.config.js            # build du frontend dans dist/
├── supabase/
│   └── schema.sql            # schéma complet Supabase (tables, RLS, fonctions, seed)
├── server/
│   ├── index.js              # point d’entrée, écoute sur process.env.PORT
│   ├── app.js                # application Express (sécurité, routes, SPA)
│   ├── config.js             # validation des variables d’environnement
│   ├── lib/                  # supabase (client serveur), auth (sessions), security (hash),
│   │                         # schemas (validation zod), mailer, pagination, http
│   ├── middleware/           # auth (session, admin), security (CSRF), errors
│   └── routes/               # auth, dashboard, missions, profile, leaderboard, admin
└── client/
    ├── index.html
    └── src/
        ├── App.jsx, main.jsx, index.css, api.js
        ├── context/AuthContext.jsx
        ├── components/       # Layout (sidebar + barre mobile), ProtectedRoute, ui
        └── pages/            # Auth, Dashboard, Missions, Leaderboard, Profile, Admin
```

**Flux de sécurité principal**

1. Le navigateur ne reçoit jamais de clé Supabase : il parle uniquement à `/api/*`.
2. Le serveur utilise la clé `service_role` (réservée au serveur) ; les RLS bloquent tout accès direct des rôles publics.
3. La session est un jeton aléatoire de 256 bits, envoyé dans un cookie `HttpOnly`, `SameSite=Lax` (et `Secure` en HTTPS). Seul son hash SHA-256 est stocké en base.
4. Les mots de passe sont hachés avec bcrypt (12 tours).
5. Une mission se valide en une seule transaction SQL (`complete_mission`) : elle vérifie que la mission est active, qu’elle a été commencée, que le délai est écoulé (horloge du serveur) et qu’elle n’a pas déjà été validée (contrainte d’unicité). Le navigateur ne fournit jamais de montant.

---

## 3. Installation locale

### Prérequis
- Node.js **22** (ou plus récent)
- Un projet **Supabase** (gratuit) : https://supabase.com

### Étapes

```bash
# 1. Dépendances (le build du frontend se lance automatiquement)
npm install

# 2. Variables d’environnement
cp .env.example .env
# Puis éditez .env : SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, APP_URL=http://localhost:3000

# 3. Démarrage
npm start
# Ouvrez http://localhost:3000
```

**Mode développement avec rechargement à chaud** (deux terminaux) :

```bash
npm run dev:server     # API sur http://localhost:3000
npm run dev:client     # interface sur http://localhost:5173 (proxy vers l’API)
```
Dans ce cas, mettez `APP_URL=http://localhost:5173` dans `.env`.

---

## 4. Installation de la base Supabase

1. Dans votre projet Supabase : **SQL Editor → New query**.
2. Copiez **tout** le contenu de `supabase/schema.sql` et cliquez sur **Run**.
3. Récupérez les identifiants : **Project Settings → API**
   - `Project URL` → `SUPABASE_URL`
   - `service_role` (secret) → `SUPABASE_SERVICE_ROLE_KEY`
4. Créez votre compte sur le site, puis promouvez-le administrateur dans le SQL Editor :

```sql
update public.profiles set role = 'admin' where lower(email) = 'votre@email.com';
```

> ⚠️ La clé `service_role` donne un accès total à la base. Ne la mettez jamais dans le frontend, dans Git ou dans une variable préfixée `VITE_`.

---

## 5. Variables d’environnement

| Variable | Obligatoire | Rôle |
|---|---|---|
| `PORT` | Fourni par l’hébergeur | Port d’écoute (`process.env.PORT`), 3000 par défaut en local |
| `NODE_ENV` | Non | `production` sur l’hébergeur |
| `APP_URL` | Oui | URL publique du site (liens e-mail, protection CSRF) |
| `SUPABASE_URL` | Oui | URL du projet Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Oui | Clé serveur Supabase (secrète) |
| `COOKIE_SECURE` | Non | `true` en HTTPS (défaut en production), `false` si le site est en HTTP |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Pour l’e-mail | Envoi des liens de réinitialisation |

**Sans SMTP** : en développement, le lien de réinitialisation s’affiche dans la console du serveur. En production, l’e-mail n’est pas envoyé et un message d’erreur est journalisé (aucun lien n’est écrit dans les logs).

---

## 6. Déploiement sur Bot-Hosting.net

1. **Créez un serveur Node.js** dans le panneau Bot-Hosting et choisissez **Node.js 22**.
2. **Envoyez les fichiers du projet** (glisser-déposer, FTP ou Git) **sans** `node_modules/`, `dist/` ni `.env`.
3. **Renseignez les variables d’environnement** dans l’onglet dédié (mêmes noms que dans `.env.example`) :
   - `NODE_ENV=production`
   - `APP_URL=https://votre-domaine` (ou l’URL fournie par l’hébergeur)
   - `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY`
   - `COOKIE_SECURE=true` si le site est en HTTPS, sinon `false`
   - Les variables SMTP si vous voulez les e-mails de réinitialisation
4. **Commande d’installation** : `npm install` (compile automatiquement le frontend via `postinstall`).
5. **Commande de démarrage** : `npm start`.
6. Le port est fourni par la plateforme via `PORT` : ne le fixez pas en dur.
7. Vérifiez : `https://votre-domaine/api/health` doit répondre `{"status":"ok"}`.

**Si le build a échoué** (message « Interface non compilée ») : relancez `npm run build` dans le terminal de l’hébergeur, puis `npm start`.

---

## 7. Référence de l’API

Toutes les routes sont préfixées par `/api`. Les réponses d’erreur ont la forme `{ "error": "message" }`.

| Méthode | Route | Accès | Description |
|---|---|---|---|
| GET | `/health` | Public | État du service |
| POST | `/auth/register` | Public | Inscription (connecte l’utilisateur) |
| POST | `/auth/login` | Public | Connexion |
| POST | `/auth/logout` | Public | Déconnexion |
| GET | `/auth/me` | Connecté | Utilisateur courant |
| POST | `/auth/forgot` | Public | Demande de réinitialisation |
| POST | `/auth/reset` | Public | Définition d’un nouveau mot de passe |
| GET | `/dashboard` | Connecté | Statistiques et dernières activités |
| GET | `/missions` | Connecté | Missions actives avec progression |
| GET | `/missions/history` | Connecté | Missions validées |
| POST | `/missions/:id/start` | Connecté | Commencer une mission |
| POST | `/missions/:id/complete` | Connecté | Valider une mission |
| GET | `/profile` | Connecté | Profil |
| PATCH | `/profile` | Connecté | Modifier le pseudonyme |
| POST | `/profile/password` | Connecté | Changer le mot de passe |
| GET | `/profile/activity` | Connecté | Historique des points (paginé) |
| GET | `/profile/logins` | Connecté | Historique des connexions |
| GET | `/leaderboard` | Connecté | Classement (paginé) |
| GET | `/admin/stats` | Admin | Indicateurs globaux |
| GET | `/admin/users` | Admin | Utilisateurs (paginé, recherche) |
| PATCH | `/admin/users/:id/status` | Admin | Activer / désactiver un compte |
| GET | `/admin/missions` | Admin | Toutes les missions |
| POST | `/admin/missions` | Admin | Créer une mission |
| PUT | `/admin/missions/:id` | Admin | Modifier une mission |
| PATCH | `/admin/missions/:id/status` | Admin | Activer / désactiver une mission |
| GET | `/admin/logs` | Admin | Journal des actions (paginé) |

---

## 8. Sécurité en place

- **Validation** de toutes les entrées côté serveur (zod) ; aucune confiance envoyée par le navigateur pour les points.
- **Injections** : requêtes paramétrées via le client Supabase, recherche restreinte à des caractères sûrs.
- **Sessions** : cookie `HttpOnly`, `SameSite=Lax`, `Secure` en HTTPS, expiration après 7 jours, révocation à la déconnexion et au changement de mot de passe.
- **CSRF** : requêtes modifiantes en JSON uniquement, contrôle de l’origine et de `Sec-Fetch-Site`.
- **Rate limiting** : 20 tentatives / 15 min sur connexion, inscription et réinitialisation ; 1000 requêtes / 15 min sur l’API.
- **En-têtes** : Helmet (CSP, anti-clickjacking, etc.).
- **Énumération** : la demande de réinitialisation répond toujours de la même façon ; la connexion garde un temps de réponse constant.
- **Base** : RLS activée sur toutes les tables, aucun accès direct pour `anon` / `authenticated`, fonctions SQL réservées au serveur.
- **Administration** : rôle vérifié côté serveur à chaque requête, toute action d’administration est journalisée (`admin_logs`).

---

## 9. Dépannage

| Symptôme | Cause probable | Solution |
|---|---|---|
| Le serveur s’arrête avec « Configuration invalide » | Variable manquante | Vérifiez `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY` |
| Connexion impossible en HTTP | Cookie `Secure` | Mettez `COOKIE_SECURE=false` |
| « Origine de la requête non autorisée » | `APP_URL` différent de l’adresse réelle | Alignez `APP_URL` sur l’URL du navigateur |
| Page blanche / « Interface non compilée » | Build absent | `npm run build` puis `npm start` |
| Erreur `relation does not exist` | Schéma non exécuté | Relancez `supabase/schema.sql` |
| Pas d’e-mail de réinitialisation | SMTP non configuré | Renseignez les variables `SMTP_*` |

---

## 10. Licence

Projet fourni à titre de base de développement. Adaptez-le à votre cadre légal : la version actuelle gère des **points virtuels sans valeur monétaire**.
