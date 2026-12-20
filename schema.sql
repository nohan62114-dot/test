-- =====================================================================
-- CASHGEN - Schéma Supabase complet
-- À exécuter UNE FOIS sur une base vide :
--   Supabase > SQL Editor > New query > coller ce fichier > Run
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. TABLES
-- ---------------------------------------------------------------------

create table if not exists public.profiles (
  id             uuid primary key default gen_random_uuid(),
  email          text not null check (position('@' in email) > 1 and char_length(email) <= 254),
  pseudonym      text not null check (pseudonym ~ '^[A-Za-z0-9_]{3,20}$'),
  password_hash  text not null,
  role           text not null default 'user' check (role in ('user', 'admin')),
  points_balance integer not null default 0 check (points_balance >= 0),
  is_active      boolean not null default true,
  last_login_at  timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create unique index if not exists profiles_email_unique on public.profiles (lower(email));
create unique index if not exists profiles_pseudonym_unique on public.profiles (lower(pseudonym));
create index if not exists profiles_ranking_idx on public.profiles (points_balance desc, created_at asc) where is_active;

create table if not exists public.missions (
  id               uuid primary key default gen_random_uuid(),
  title            text not null check (char_length(title) between 3 and 120),
  description      text not null default '' check (char_length(description) <= 2000),
  image_url        text not null,
  action_url       text,
  reward_points    integer not null check (reward_points between 1 and 100000),
  required_seconds integer not null default 30 check (required_seconds between 0 and 86400),
  is_active        boolean not null default true,
  created_by       uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists missions_active_idx on public.missions (is_active, created_at desc);

-- Une seule ligne par (utilisateur, mission) : empêche toute double validation.
create table if not exists public.mission_completions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  mission_id    uuid not null references public.missions (id) on delete cascade,
  status        text not null default 'in_progress' check (status in ('in_progress', 'completed')),
  started_at    timestamptz not null default now(),
  completed_at  timestamptz,
  reward_points integer,
  created_at    timestamptz not null default now(),
  constraint mission_completions_user_mission_key unique (user_id, mission_id),
  constraint mission_completions_state_check check (
    (status = 'in_progress' and completed_at is null and reward_points is null)
    or (status = 'completed' and completed_at is not null and reward_points is not null)
  )
);
create index if not exists mission_completions_user_idx on public.mission_completions (user_id, status);

create table if not exists public.point_transactions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  amount        integer not null check (amount <> 0),
  balance_after integer not null check (balance_after >= 0),
  kind          text not null check (kind in ('mission_reward')),
  description   text not null,
  mission_id    uuid references public.missions (id) on delete set null,
  created_at    timestamptz not null default now()
);
create index if not exists point_transactions_user_idx on public.point_transactions (user_id, created_at desc);

create table if not exists public.admin_logs (
  id          uuid primary key default gen_random_uuid(),
  admin_id    uuid references public.profiles (id) on delete set null,
  action      text not null,
  target_type text,
  target_id   text,
  details     jsonb not null default '{}'::jsonb,
  ip          text,
  created_at  timestamptz not null default now()
);
create index if not exists admin_logs_created_idx on public.admin_logs (created_at desc);

create table if not exists public.login_history (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  success    boolean not null,
  ip         text,
  user_agent text,
  created_at timestamptz not null default now()
);
create index if not exists login_history_user_idx on public.login_history (user_id, created_at desc);

create table if not exists public.sessions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  token_hash text not null unique,
  ip         text,
  user_agent text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);
create index if not exists sessions_user_idx on public.sessions (user_id);

create table if not exists public.password_resets (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at    timestamptz,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 2. TRIGGERS updated_at
-- ---------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists missions_set_updated_at on public.missions;
create trigger missions_set_updated_at before update on public.missions
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 3. FONCTIONS MÉTIER (points et missions, exécutées côté base, atomiques)
-- ---------------------------------------------------------------------

-- Valide une mission : vérifie le démarrage, le délai, l'absence de double
-- validation, crédite les points et écrit l'historique, dans UNE transaction.
create or replace function public.complete_mission(p_user_id uuid, p_mission_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  m missions%rowtype;
  c mission_completions%rowtype;
  v_unlock_at timestamptz;
  v_balance integer;
begin
  select * into m from missions where id = p_mission_id and is_active for share;
  if not found then
    raise exception 'MISSION_UNAVAILABLE';
  end if;

  select * into c from mission_completions
    where user_id = p_user_id and mission_id = p_mission_id for update;
  if not found then
    raise exception 'MISSION_NOT_STARTED';
  end if;
  if c.status = 'completed' then
    raise exception 'MISSION_ALREADY_COMPLETED';
  end if;

  v_unlock_at := c.started_at + make_interval(secs => m.required_seconds);
  if now() < v_unlock_at then
    raise exception 'MISSION_TOO_EARLY'
      using hint = ceil(extract(epoch from (v_unlock_at - now())))::int::text;
  end if;

  update mission_completions
     set status = 'completed', completed_at = now(), reward_points = m.reward_points
   where id = c.id;

  update profiles
     set points_balance = points_balance + m.reward_points
   where id = p_user_id
  returning points_balance into v_balance;

  if v_balance is null then
    raise exception 'USER_NOT_FOUND';
  end if;

  insert into point_transactions (user_id, amount, balance_after, kind, description, mission_id)
  values (p_user_id, m.reward_points, v_balance, 'mission_reward',
          'Mission validée : ' || m.title, m.id);

  return jsonb_build_object(
    'reward_points', m.reward_points,
    'balance', v_balance,
    'completed_at', now()
  );
end;
$$;

-- Statistiques personnelles (tableau de bord).
create or replace function public.get_user_stats(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'total_earned', coalesce((select sum(amount) from point_transactions
                               where user_id = p_user_id and amount > 0), 0),
    'completed_count', (select count(*) from mission_completions
                         where user_id = p_user_id and status = 'completed'),
    'in_progress_count', (select count(*) from mission_completions
                           where user_id = p_user_id and status = 'in_progress'),
    'earned_7d', coalesce((select sum(amount) from point_transactions
                            where user_id = p_user_id
                              and created_at >= now() - interval '7 days'), 0),
    'average_reward', coalesce((select round(avg(reward_points)) from mission_completions
                                 where user_id = p_user_id and status = 'completed'), 0),
    'daily', (
      select coalesce(jsonb_agg(jsonb_build_object('day', d.day_value, 'amount', d.amount)
                                order by d.day_value), '[]'::jsonb)
      from (
        select g.d_day::date as day_value,
               coalesce((select sum(pt.amount) from point_transactions pt
                          where pt.user_id = p_user_id
                            and pt.created_at::date = g.d_day::date), 0) as amount
        from generate_series(current_date - 6, current_date, interval '1 day') as g(d_day)
      ) d
    )
  );
$$;

-- Indicateurs globaux (administration).
create or replace function public.admin_stats()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'total_users', (select count(*) from profiles),
    'active_users', (select count(*) from profiles where is_active),
    'new_users_7d', (select count(*) from profiles where created_at >= now() - interval '7 days'),
    'total_missions', (select count(*) from missions),
    'active_missions', (select count(*) from missions where is_active),
    'completions', (select count(*) from mission_completions where status = 'completed'),
    'points_distributed', coalesce((select sum(amount) from point_transactions), 0),
    'total_balance', coalesce((select sum(points_balance) from profiles), 0)
  );
$$;

-- ---------------------------------------------------------------------
-- 4. SÉCURITÉ : RLS + PERMISSIONS
-- Le serveur Node utilise la clé service_role (bypass RLS).
-- anon et authenticated n'ont AUCUN accès aux tables sensibles.
-- ---------------------------------------------------------------------

alter table public.profiles            enable row level security;
alter table public.missions            enable row level security;
alter table public.mission_completions enable row level security;
alter table public.point_transactions  enable row level security;
alter table public.admin_logs          enable row level security;
alter table public.login_history       enable row level security;
alter table public.sessions            enable row level security;
alter table public.password_resets     enable row level security;

-- Retire tout accès direct aux rôles publics.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

-- Politique explicite : seul le service_role (serveur) gère les données.
create policy "service_role_profiles" on public.profiles for all to service_role using (true) with check (true);
create policy "service_role_missions" on public.missions for all to service_role using (true) with check (true);
create policy "service_role_completions" on public.mission_completions for all to service_role using (true) with check (true);
create policy "service_role_transactions" on public.point_transactions for all to service_role using (true) with check (true);
create policy "service_role_admin_logs" on public.admin_logs for all to service_role using (true) with check (true);
create policy "service_role_login_history" on public.login_history for all to service_role using (true) with check (true);
create policy "service_role_sessions" on public.sessions for all to service_role using (true) with check (true);
create policy "service_role_password_resets" on public.password_resets for all to service_role using (true) with check (true);

-- Lecture publique limitée : uniquement les missions actives, sans données sensibles.
grant select on public.missions to anon, authenticated;
create policy "missions_public_read_active" on public.missions
  for select to anon, authenticated using (is_active);

-- Fonctions métier : exécutables uniquement par le serveur.
grant execute on function public.complete_mission(uuid, uuid) to service_role;
grant execute on function public.get_user_stats(uuid) to service_role;
grant execute on function public.admin_stats() to service_role;

-- ---------------------------------------------------------------------
-- 5. DONNÉES DE DÉMONSTRATION (insérées seulement si la table est vide)
-- ---------------------------------------------------------------------

do $$
begin
  if not exists (select 1 from public.missions) then
    insert into public.missions (title, description, image_url, reward_points, required_seconds, is_active) values
      ('Découverte de CASHGEN',
       'Parcourez la plateforme et familiarisez-vous avec le tableau de bord. Patientez le temps requis puis validez la mission.',
       'https://picsum.photos/seed/cashgen-1/800/450', 50, 30, true),
      ('Lecture du guide',
       'Prenez quelques minutes pour lire le guide d''utilisation du système de points virtuels.',
       'https://picsum.photos/seed/cashgen-2/800/450', 120, 60, true),
      ('Défi quotidien',
       'Revenez chaque jour et accomplissez le défi proposé pour renforcer votre position au classement.',
       'https://picsum.photos/seed/cashgen-3/800/450', 200, 90, true),
      ('Mission élite',
       'Mission réservée aux joueurs assidus. Récompense élevée pour un effort soutenu.',
       'https://picsum.photos/seed/cashgen-4/800/450', 500, 120, true);
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 6. PREMIER ADMINISTRATEUR
-- Après avoir créé votre compte sur le site, exécutez :
--   update public.profiles set role = 'admin' where lower(email) = 'votre@email.com';
-- ---------------------------------------------------------------------
