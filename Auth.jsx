import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Alert } from '../components/ui.jsx';

function AuthShell({ title, subtitle, footer, children }) {
  return (
    <div className="auth-page">
      <div className="orb orb-1" />
      <div className="orb orb-2" />
      <div className="auth-card card fade-up">
        <div className="brand brand-lg">
          <span className="brand-mark">C</span>
          <span>CASHGEN</span>
        </div>
        <div>
          <h1>{title}</h1>
          {subtitle && <p className="muted">{subtitle}</p>}
        </div>
        {children}
        {footer && <div className="auth-footer">{footer}</div>}
      </div>
    </div>
  );
}

export function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const update = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await login(form.email, form.password);
      navigate(location.state?.from || '/dashboard', { replace: true });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Connexion"
      subtitle="Accédez à vos missions et à votre solde de points."
      footer={
        <>
          <div>
            Pas encore de compte ? <Link to="/register">Créer un compte</Link>
          </div>
          <div>
            <Link to="/forgot-password">Mot de passe oublié ?</Link>
          </div>
        </>
      }
    >
      <form className="form-stack" onSubmit={submit}>
        <Alert>{error}</Alert>
        <label className="field">
          <span>E-mail</span>
          <input className="input" type="email" name="email" autoComplete="email" required value={form.email} onChange={update} />
        </label>
        <label className="field">
          <span>Mot de passe</span>
          <input className="input" type="password" name="password" autoComplete="current-password" required value={form.password} onChange={update} />
        </label>
        <button className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Connexion…' : 'Se connecter'}
        </button>
      </form>
    </AuthShell>
  );
}

export function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ pseudonym: '', email: '', password: '', confirm: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const update = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (form.password !== form.confirm) {
      setError('Les deux mots de passe ne correspondent pas.');
      return;
    }
    setBusy(true);
    try {
      await register({ pseudonym: form.pseudonym, email: form.email, password: form.password });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Créer un compte"
      subtitle="Rejoignez le classement et gagnez des points virtuels."
      footer={
        <div>
          Vous avez déjà un compte ? <Link to="/login">Se connecter</Link>
        </div>
      }
    >
      <form className="form-stack" onSubmit={submit}>
        <Alert>{error}</Alert>
        <label className="field">
          <span>Pseudonyme</span>
          <input className="input" name="pseudonym" required minLength={3} maxLength={20} pattern="[A-Za-z0-9_]{3,20}" title="3 à 20 caractères : lettres, chiffres ou _" value={form.pseudonym} onChange={update} />
        </label>
        <label className="field">
          <span>E-mail</span>
          <input className="input" type="email" name="email" autoComplete="email" required value={form.email} onChange={update} />
        </label>
        <label className="field">
          <span>Mot de passe</span>
          <input className="input" type="password" name="password" autoComplete="new-password" required minLength={10} value={form.password} onChange={update} />
          <small className="hint">10 caractères minimum, avec au moins une lettre et un chiffre.</small>
        </label>
        <label className="field">
          <span>Confirmer le mot de passe</span>
          <input className="input" type="password" name="confirm" autoComplete="new-password" required value={form.confirm} onChange={update} />
        </label>
        <button className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Création…' : 'Créer mon compte'}
        </button>
      </form>
    </AuthShell>
  );
}

export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const data = await api.post('/auth/forgot', { email });
      setMessage(data.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Mot de passe oublié"
      subtitle="Indiquez votre e-mail : nous vous enverrons un lien de réinitialisation valable 30 minutes."
      footer={<Link to="/login">Retour à la connexion</Link>}
    >
      <form className="form-stack" onSubmit={submit}>
        <Alert>{error}</Alert>
        <Alert type="success">{message}</Alert>
        <label className="field">
          <span>E-mail</span>
          <input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <button className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Envoi…' : 'Envoyer le lien'}
        </button>
      </form>
    </AuthShell>
  );
}

export function ResetPassword() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [form, setForm] = useState({ password: '', confirm: '' });
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const update = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (form.password !== form.confirm) {
      setError('Les deux mots de passe ne correspondent pas.');
      return;
    }
    setBusy(true);
    try {
      const data = await api.post('/auth/reset', { token, password: form.password });
      setMessage(data.message);
      setForm({ password: '', confirm: '' });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Nouveau mot de passe"
      subtitle="Choisissez un nouveau mot de passe pour votre compte."
      footer={<Link to="/login">Retour à la connexion</Link>}
    >
      {!token ? (
        <Alert>Lien incomplet. Ouvrez le lien reçu par e-mail.</Alert>
      ) : (
        <form className="form-stack" onSubmit={submit}>
          <Alert>{error}</Alert>
          <Alert type="success">{message}</Alert>
          <label className="field">
            <span>Nouveau mot de passe</span>
            <input className="input" type="password" name="password" autoComplete="new-password" required minLength={10} value={form.password} onChange={update} />
          </label>
          <label className="field">
            <span>Confirmer</span>
            <input className="input" type="password" name="confirm" autoComplete="new-password" required value={form.confirm} onChange={update} />
          </label>
          <button className="btn btn-primary btn-block" disabled={busy}>
            {busy ? 'Enregistrement…' : 'Enregistrer le mot de passe'}
          </button>
        </form>
      )}
    </AuthShell>
  );
}
