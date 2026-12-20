import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Alert, Icon, Loader, Pagination, formatDate, formatPoints } from '../components/ui.jsx';

export default function Profile() {
  const { user, refresh, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Profil</h1>
          <p className="muted">Gérez vos informations, votre sécurité et consultez votre historique.</p>
        </div>
        <button
          className="btn btn-danger"
          onClick={async () => {
            await logout();
            navigate('/login', { replace: true });
          }}
        >
          <Icon name="logout" size={18} /> Se déconnecter
        </button>
      </header>

      <div className="grid-2">
        <section className="card stack">
          <div className="profile-head">
            <div className="avatar avatar-lg">{user.pseudonym.charAt(0).toUpperCase()}</div>
            <div>
              <h2>{user.pseudonym}</h2>
              <span className="badge">{user.role === 'admin' ? 'Administrateur' : 'Membre'}</span>
            </div>
          </div>
          <div className="kv">
            <span className="muted">E-mail</span>
            <span className="truncate">{user.email}</span>
            <span className="muted">Inscrit le</span>
            <span>{formatDate(user.created_at)}</span>
            <span className="muted">Solde</span>
            <span className="amount">{formatPoints(user.points_balance)} pts</span>
          </div>
          <PseudonymForm current={user.pseudonym} onSaved={refresh} />
        </section>

        <section className="card stack">
          <h3>Sécurité</h3>
          <PasswordForm />
        </section>
      </div>

      <div className="grid-2">
        <ActivityCard />
        <LoginHistoryCard />
      </div>
    </div>
  );
}

function PseudonymForm({ current, onSaved }) {
  const [value, setValue] = useState(current);
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setMessage(null);
    setBusy(true);
    try {
      await api.patch('/profile', { pseudonym: value });
      await onSaved();
      setMessage({ type: 'success', text: 'Pseudonyme mis à jour.' });
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="form-stack" onSubmit={submit}>
      <Alert>{message?.type === 'error' ? message.text : ''}</Alert>
      <Alert type="success">{message?.type === 'success' ? message.text : ''}</Alert>
      <label className="field">
        <span>Pseudonyme</span>
        <input
          className="input"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          minLength={3}
          maxLength={20}
          pattern="[A-Za-z0-9_]{3,20}"
          title="3 à 20 caractères : lettres, chiffres ou _"
          required
        />
      </label>
      <button className="btn btn-primary" disabled={busy || value === current}>
        {busy ? 'Enregistrement…' : 'Mettre à jour le pseudonyme'}
      </button>
    </form>
  );
}

function PasswordForm() {
  const [form, setForm] = useState({ current_password: '', new_password: '', confirm: '' });
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);

  const update = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const submit = async (event) => {
    event.preventDefault();
    setMessage(null);
    if (form.new_password !== form.confirm) {
      setMessage({ type: 'error', text: 'Les nouveaux mots de passe ne correspondent pas.' });
      return;
    }
    setBusy(true);
    try {
      const data = await api.post('/profile/password', {
        current_password: form.current_password,
        new_password: form.new_password,
      });
      setForm({ current_password: '', new_password: '', confirm: '' });
      setMessage({ type: 'success', text: data.message });
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="form-stack" onSubmit={submit}>
      <Alert>{message?.type === 'error' ? message.text : ''}</Alert>
      <Alert type="success">{message?.type === 'success' ? message.text : ''}</Alert>
      <label className="field">
        <span>Mot de passe actuel</span>
        <input className="input" type="password" name="current_password" autoComplete="current-password" required value={form.current_password} onChange={update} />
      </label>
      <label className="field">
        <span>Nouveau mot de passe</span>
        <input className="input" type="password" name="new_password" autoComplete="new-password" required minLength={10} value={form.new_password} onChange={update} />
      </label>
      <label className="field">
        <span>Confirmer le nouveau mot de passe</span>
        <input className="input" type="password" name="confirm" autoComplete="new-password" required value={form.confirm} onChange={update} />
      </label>
      <button className="btn btn-primary" disabled={busy}>
        {busy ? 'Mise à jour…' : 'Changer le mot de passe'}
      </button>
    </form>
  );
}

function ActivityCard() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setData(null);
    api
      .get(`/profile/activity?page=${page}&pageSize=8`)
      .then(setData)
      .catch((err) => setError(err.message));
  }, [page]);

  return (
    <section className="card stack">
      <h3>Historique des activités</h3>
      <Alert>{error}</Alert>
      {!data && !error && <Loader />}
      {data && data.items.length === 0 && <p className="muted">Aucun mouvement de points pour le moment.</p>}
      {data && data.items.length > 0 && (
        <div className="list">
          {data.items.map((item) => (
            <div className="list-row" key={item.id}>
              <div className="grow">
                <strong className="truncate">{item.description}</strong>
                <div className="small muted">
                  {formatDate(item.created_at, true)} · solde : {formatPoints(item.balance_after)} pts
                </div>
              </div>
              <span className={`amount ${item.amount > 0 ? 'pos' : 'neg'}`}>
                {item.amount > 0 ? '+' : ''}
                {formatPoints(item.amount)}
              </span>
            </div>
          ))}
        </div>
      )}
      {data && <Pagination page={data.page} totalPages={data.totalPages} onChange={setPage} />}
    </section>
  );
}

function LoginHistoryCard() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/profile/logins')
      .then((data) => setItems(data.items))
      .catch((err) => setError(err.message));
  }, []);

  return (
    <section className="card stack">
      <h3>Historique des connexions</h3>
      <Alert>{error}</Alert>
      {!items && !error && <Loader />}
      {items && items.length === 0 && <p className="muted">Aucune connexion enregistrée.</p>}
      {items && items.length > 0 && (
        <div className="list">
          {items.map((item) => (
            <div className="list-row" key={item.id}>
              <span className={`status-dot ${item.success ? 'ok' : 'ko'}`} aria-hidden="true" />
              <div className="grow">
                <strong>{item.success ? 'Connexion réussie' : 'Tentative échouée'}</strong>
                <div className="small muted truncate">
                  {formatDate(item.created_at, true)} · {item.ip ?? 'IP inconnue'}
                </div>
                <div className="small muted truncate">{item.user_agent}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
