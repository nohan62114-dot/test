import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { Alert, Icon, Loader, StatCard, formatDate, formatPoints, useCountUp } from '../components/ui.jsx';

const DAY_LABELS = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/dashboard').then(setData).catch((err) => setError(err.message));
  }, []);

  const balance = useCountUp(data?.user.points_balance ?? 0);

  if (error) return <div className="page"><Alert>{error}</Alert></div>;
  if (!data) return <Loader />;

  const { user, stats, activity } = data;
  const maxDaily = Math.max(1, ...stats.daily.map((d) => Number(d.amount)));

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Bonjour, {user.pseudonym}</h1>
          <p className="muted">Voici l’état de votre activité sur CASHGEN.</p>
        </div>
        <Link to="/missions" className="btn btn-primary">
          <Icon name="missions" size={18} /> Voir les missions
        </Link>
      </header>

      <section className="card hero fade-up">
        <div className="hero-label">
          <Icon name="coins" /> Solde de points virtuels
        </div>
        <div className="hero-value">{formatPoints(balance)} <span>pts</span></div>
        <div className="muted small">Dernière connexion : {formatDate(user.last_login_at, true)}</div>
      </section>

      <section className="grid-stats">
        <StatCard label="Missions terminées" value={formatPoints(stats.completed_count)} icon="check" accent="blue" />
        <StatCard label="Missions en cours" value={formatPoints(stats.in_progress_count)} icon="clock" accent="violet" />
        <StatCard label="Total gagné" value={`${formatPoints(stats.total_earned)} pts`} icon="coins" accent="blue" />
        <StatCard label="Gains (7 jours)" value={`${formatPoints(stats.earned_7d)} pts`} hint={`Récompense moyenne : ${formatPoints(stats.average_reward)} pts`} icon="missions" accent="violet" />
      </section>

      <div className="grid-2">
        <section className="card">
          <h3>Activité des 7 derniers jours</h3>
          <div className="bars" role="img" aria-label="Points gagnés par jour">
            {stats.daily.map((day) => {
              const height = (Number(day.amount) / maxDaily) * 100;
              const date = new Date(`${day.day}T12:00:00`);
              return (
                <div className="bar" key={day.day}>
                  <span className="bar-value small">{Number(day.amount) > 0 ? formatPoints(day.amount) : ''}</span>
                  <div className="bar-track">
                    <div className="bar-fill" style={{ height: `${Math.max(height, 3)}%` }} />
                  </div>
                  <span className="bar-label">{DAY_LABELS[date.getDay()]}</span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="card">
          <h3>Dernières activités</h3>
          {activity.length === 0 ? (
            <p className="muted">Aucune activité pour le moment. Validez votre première mission pour commencer.</p>
          ) : (
            <div className="list">
              {activity.map((item) => (
                <div className="list-row" key={item.id}>
                  <div className="grow">
                    <strong className="truncate">{item.description}</strong>
                    <div className="small muted">{formatDate(item.created_at, true)}</div>
                  </div>
                  <span className={`amount ${item.amount > 0 ? 'pos' : 'neg'}`}>
                    {item.amount > 0 ? '+' : ''}
                    {formatPoints(item.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
