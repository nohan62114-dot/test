import { useCallback, useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Alert, Loader, Modal, Pagination, StatCard, formatDate, formatPoints } from '../components/ui.jsx';

const TABS = [
  { to: '/admin', label: 'Statistiques', end: true },
  { to: '/admin/users', label: 'Utilisateurs' },
  { to: '/admin/missions', label: 'Missions' },
  { to: '/admin/logs', label: 'Journal' },
];

export function AdminLayout() {
  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Administration</h1>
          <p className="muted">Espace sécurisé : chaque action sensible est journalisée.</p>
        </div>
      </header>
      <nav className="tabs" aria-label="Sections d’administration">
        {TABS.map((tab) => (
          <NavLink key={tab.to} to={tab.to} end={tab.end} className={({ isActive }) => `tab${isActive ? ' active' : ''}`}>
            {tab.label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </div>
  );
}

export function AdminStats() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/admin/stats').then((d) => setStats(d.stats)).catch((err) => setError(err.message));
  }, []);

  if (error) return <Alert>{error}</Alert>;
  if (!stats) return <Loader />;

  return (
    <section className="grid-stats">
      <StatCard label="Utilisateurs" value={formatPoints(stats.total_users)} hint={`${formatPoints(stats.active_users)} actifs`} icon="users" accent="blue" />
      <StatCard label="Nouveaux (7 jours)" value={formatPoints(stats.new_users_7d)} icon="users" accent="violet" />
      <StatCard label="Missions" value={formatPoints(stats.total_missions)} hint={`${formatPoints(stats.active_missions)} actives`} icon="missions" accent="blue" />
      <StatCard label="Missions validées" value={formatPoints(stats.completions)} icon="check" accent="violet" />
      <StatCard label="Points distribués" value={formatPoints(stats.points_distributed)} icon="coins" accent="blue" />
      <StatCard label="Solde total en circulation" value={formatPoints(stats.total_balance)} icon="coins" accent="violet" />
    </section>
  );
}

export function AdminUsers() {
  const { user: me } = useAuth();
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(query.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  const load = useCallback(async () => {
    try {
      const result = await api.get(`/admin/users?page=${page}&pageSize=15&q=${encodeURIComponent(search)}`);
      setData(result);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, [page, search]);

  useEffect(() => {
    load();
  }, [load]);

  const toggle = async (target) => {
    setBusyId(target.id);
    setError('');
    try {
      await api.patch(`/admin/users/${target.id}/status`, { is_active: !target.is_active });
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="card stack">
      <div className="toolbar">
        <input
          className="input"
          placeholder="Rechercher par pseudonyme ou e-mail…"
          value={query}
          maxLength={60}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Rechercher un utilisateur"
        />
      </div>
      <Alert>{error}</Alert>
      {!data && !error && <Loader />}
      {data && (
        <>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Pseudonyme</th>
                  <th>E-mail</th>
                  <th>Rôle</th>
                  <th>Points</th>
                  <th>Statut</th>
                  <th>Inscrit le</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((u) => (
                  <tr key={u.id}>
                    <td>{u.pseudonym}</td>
                    <td>{u.email}</td>
                    <td>
                      <span className={`badge ${u.role === 'admin' ? 'badge-violet' : ''}`}>{u.role}</span>
                    </td>
                    <td>{formatPoints(u.points_balance)}</td>
                    <td>
                      <span className={`badge ${u.is_active ? 'badge-success' : 'badge-danger'}`}>
                        {u.is_active ? 'Actif' : 'Désactivé'}
                      </span>
                    </td>
                    <td>{formatDate(u.created_at)}</td>
                    <td>
                      <button
                        className={`btn btn-sm ${u.is_active ? 'btn-danger' : 'btn-ghost'}`}
                        disabled={u.id === me.id || busyId === u.id}
                        onClick={() => toggle(u)}
                        title={u.id === me.id ? 'Vous ne pouvez pas modifier votre propre compte' : ''}
                      >
                        {u.is_active ? 'Désactiver' : 'Activer'}
                      </button>
                    </td>
                  </tr>
                ))}
                {data.items.length === 0 && (
                  <tr>
                    <td colSpan={7} className="muted">Aucun utilisateur trouvé.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <Pagination page={data.page} totalPages={data.totalPages} onChange={setPage} />
        </>
      )}
    </section>
  );
}

const EMPTY_MISSION = {
  title: '',
  description: '',
  image_url: '',
  action_url: '',
  reward_points: 50,
  required_seconds: 30,
  is_active: true,
};

export function AdminMissions() {
  const [missions, setMissions] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [editing, setEditing] = useState(null); // null | 'new' | mission
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    const data = await api.get('/admin/missions');
    setMissions(data.missions);
  }, []);

  useEffect(() => {
    load().catch((err) => setError(err.message));
  }, [load]);

  const toggle = async (mission) => {
    setBusyId(mission.id);
    setError('');
    setSuccess('');
    try {
      await api.patch(`/admin/missions/${mission.id}/status`, { is_active: !mission.is_active });
      setSuccess(`Mission « ${mission.title} » ${mission.is_active ? 'désactivée' : 'activée'}.`);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="stack">
      <div className="toolbar toolbar-end">
        <button className="btn btn-primary" onClick={() => setEditing('new')}>
          <span aria-hidden="true">+</span> Nouvelle mission
        </button>
      </div>
      <Alert>{error}</Alert>
      <Alert type="success">{success}</Alert>
      {!missions && !error && <Loader />}

      {missions && (
        <div className="table-wrap card">
          <table className="table">
            <thead>
              <tr>
                <th>Titre</th>
                <th>Récompense</th>
                <th>Délai</th>
                <th>Statut</th>
                <th>Créée le</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {missions.map((m) => (
                <tr key={m.id}>
                  <td className="truncate-cell">{m.title}</td>
                  <td>{formatPoints(m.reward_points)} pts</td>
                  <td>{m.required_seconds} s</td>
                  <td>
                    <span className={`badge ${m.is_active ? 'badge-success' : ''}`}>{m.is_active ? 'Active' : 'Inactive'}</span>
                  </td>
                  <td>{formatDate(m.created_at)}</td>
                  <td className="row-actions">
                    <button className="btn btn-ghost btn-sm" onClick={() => setEditing(m)}>
                      Modifier
                    </button>
                    <button className="btn btn-ghost btn-sm" disabled={busyId === m.id} onClick={() => toggle(m)}>
                      {m.is_active ? 'Désactiver' : 'Activer'}
                    </button>
                  </td>
                </tr>
              ))}
              {missions.length === 0 && (
                <tr>
                  <td colSpan={6} className="muted">Aucune mission. Créez la première.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <Modal title={editing === 'new' ? 'Nouvelle mission' : 'Modifier la mission'} onClose={() => setEditing(null)}>
          <MissionForm
            initial={editing === 'new' ? null : editing}
            onCancel={() => setEditing(null)}
            onSaved={async (message) => {
              setEditing(null);
              setSuccess(message);
              setError('');
              await load();
            }}
          />
        </Modal>
      )}
    </section>
  );
}

function MissionForm({ initial, onSaved, onCancel }) {
  const [form, setForm] = useState(() =>
    initial
      ? {
          title: initial.title,
          description: initial.description ?? '',
          image_url: initial.image_url ?? '',
          action_url: initial.action_url ?? '',
          reward_points: initial.reward_points,
          required_seconds: initial.required_seconds,
          is_active: initial.is_active,
        }
      : EMPTY_MISSION,
  );
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const update = (event) => {
    const { name, value, type, checked } = event.target;
    setForm((current) => ({ ...current, [name]: type === 'checkbox' ? checked : value }));
  };

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    const payload = {
      ...form,
      reward_points: Number(form.reward_points),
      required_seconds: Number(form.required_seconds),
    };
    try {
      if (initial) {
        await api.put(`/admin/missions/${initial.id}`, payload);
        await onSaved('Mission mise à jour.');
      } else {
        await api.post('/admin/missions', payload);
        await onSaved('Mission créée.');
      }
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <form className="form-stack" onSubmit={submit}>
      <Alert>{error}</Alert>
      <label className="field">
        <span>Titre</span>
        <input className="input" name="title" required minLength={3} maxLength={120} value={form.title} onChange={update} />
      </label>
      <label className="field">
        <span>Description</span>
        <textarea className="input" name="description" maxLength={2000} value={form.description} onChange={update} />
      </label>
      <label className="field">
        <span>URL de l’image (https)</span>
        <input className="input" type="url" name="image_url" required value={form.image_url} onChange={update} />
      </label>
      <label className="field">
        <span>Lien à ouvrir (facultatif)</span>
        <input className="input" type="url" name="action_url" value={form.action_url} onChange={update} />
      </label>
      <div className="grid-2 tight">
        <label className="field">
          <span>Récompense (points)</span>
          <input className="input" type="number" name="reward_points" min={1} max={100000} required value={form.reward_points} onChange={update} />
        </label>
        <label className="field">
          <span>Délai avant validation (secondes)</span>
          <input className="input" type="number" name="required_seconds" min={0} max={86400} required value={form.required_seconds} onChange={update} />
        </label>
      </div>
      <label className="checkbox">
        <input type="checkbox" name="is_active" checked={form.is_active} onChange={update} />
        <span>Mission active (visible par les joueurs)</span>
      </label>
      <div className="row-actions end">
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          Annuler
        </button>
        <button className="btn btn-primary" disabled={busy}>
          {busy ? 'Enregistrement…' : initial ? 'Enregistrer' : 'Créer la mission'}
        </button>
      </div>
    </form>
  );
}

export function AdminLogs() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setData(null);
    api
      .get(`/admin/logs?page=${page}&pageSize=20`)
      .then(setData)
      .catch((err) => setError(err.message));
  }, [page]);

  return (
    <section className="card stack">
      <h3>Journal des actions administratives</h3>
      <Alert>{error}</Alert>
      {!data && !error && <Loader />}
      {data && (
        <>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Administrateur</th>
                  <th>Action</th>
                  <th>Cible</th>
                  <th>Détails</th>
                  <th>IP</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((log) => (
                  <tr key={log.id}>
                    <td>{formatDate(log.created_at, true)}</td>
                    <td>{log.admin?.pseudonym ?? 'Compte supprimé'}</td>
                    <td><code>{log.action}</code></td>
                    <td className="small">{log.target_type}</td>
                    <td className="small muted">{log.details?.title ?? log.details?.pseudonym ?? '—'}</td>
                    <td className="small muted">{log.ip ?? '—'}</td>
                  </tr>
                ))}
                {data.items.length === 0 && (
                  <tr>
                    <td colSpan={6} className="muted">Aucune action enregistrée.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <Pagination page={data.page} totalPages={data.totalPages} onChange={setPage} />
        </>
      )}
    </section>
  );
}
