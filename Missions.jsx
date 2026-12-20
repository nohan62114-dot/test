import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Alert, Icon, Loader, formatDate, formatDuration, formatPoints, useNow } from '../components/ui.jsx';

export default function Missions() {
  const { refresh } = useAuth();
  const [tab, setTab] = useState('available');
  const [missions, setMissions] = useState(null);
  const [history, setHistory] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    const [missionsData, historyData] = await Promise.all([api.get('/missions'), api.get('/missions/history')]);
    setMissions(missionsData.missions);
    setHistory(historyData.history);
  }, []);

  useEffect(() => {
    load().catch((err) => setError(err.message));
  }, [load]);

  const run = async (missionId, action) => {
    setBusyId(missionId);
    setError('');
    setSuccess('');
    try {
      await action();
    } catch (err) {
      setError(err.message);
      await load().catch(() => {});
    } finally {
      setBusyId(null);
    }
  };

  const start = (mission) =>
    run(mission.id, async () => {
      await api.post(`/missions/${mission.id}/start`);
      await load();
    });

  const complete = (mission) =>
    run(mission.id, async () => {
      const result = await api.post(`/missions/${mission.id}/complete`);
      await Promise.all([load(), refresh()]);
      setSuccess(`Mission validée : +${formatPoints(result.reward_points)} points ajoutés à votre solde.`);
    });

  if (!missions || !history) {
    return (
      <div className="page">
        <Alert>{error}</Alert>
        {!error && <Loader />}
      </div>
    );
  }

  const available = missions.filter((m) => m.progress?.status !== 'completed');

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Missions</h1>
          <p className="muted">
            Commencez une mission, patientez le temps requis, puis validez-la pour gagner des points virtuels.
          </p>
        </div>
      </header>

      <nav className="tabs" aria-label="Filtre des missions">
        <button className={`tab${tab === 'available' ? ' active' : ''}`} onClick={() => setTab('available')}>
          Disponibles ({available.length})
        </button>
        <button className={`tab${tab === 'history' ? ' active' : ''}`} onClick={() => setTab('history')}>
          Historique ({history.length})
        </button>
      </nav>

      <Alert>{error}</Alert>
      <Alert type="success">{success}</Alert>

      {tab === 'available' &&
        (available.length === 0 ? (
          <div className="card empty">Aucune mission disponible pour le moment. Revenez bientôt !</div>
        ) : (
          <div className="mission-grid">
            {available.map((mission) => (
              <MissionCard
                key={mission.id}
                mission={mission}
                busy={busyId === mission.id}
                onStart={() => start(mission)}
                onComplete={() => complete(mission)}
              />
            ))}
          </div>
        ))}

      {tab === 'history' &&
        (history.length === 0 ? (
          <div className="card empty">Vous n’avez encore validé aucune mission.</div>
        ) : (
          <div className="card list">
            {history.map((item) => (
              <div className="list-row" key={item.id}>
                <div className="thumb">{item.mission?.image_url && <img src={item.mission.image_url} alt="" loading="lazy" />}</div>
                <div className="grow">
                  <strong className="truncate">{item.mission?.title ?? 'Mission archivée'}</strong>
                  <div className="small muted">Validée le {formatDate(item.completed_at, true)}</div>
                </div>
                <span className="amount pos">+{formatPoints(item.reward_points)} pts</span>
              </div>
            ))}
          </div>
        ))}
    </div>
  );
}

function MissionCard({ mission, busy, onStart, onComplete }) {
  const now = useNow();
  const progress = mission.progress;
  const inProgress = progress?.status === 'in_progress';
  const availableAt = progress?.available_at ? new Date(progress.available_at).getTime() : 0;
  const remainingMs = inProgress ? Math.max(0, availableAt - now) : 0;
  const ready = inProgress && remainingMs === 0;
  const totalMs = mission.required_seconds * 1000;
  const percent = inProgress && totalMs > 0 ? Math.min(100, ((totalMs - remainingMs) / totalMs) * 100) : 100;

  return (
    <article className="card mission-card fade-up">
      <div className="mission-media">
        <img
          src={mission.image_url}
          alt=""
          loading="lazy"
          onError={(event) => {
            event.currentTarget.style.display = 'none';
          }}
        />
        <span className="reward-chip">+{formatPoints(mission.reward_points)} pts</span>
      </div>

      <div className="mission-body">
        <h3>{mission.title}</h3>
        <p className="muted clamp">{mission.description || 'Aucune description.'}</p>

        <div className="mission-meta">
          <span className="badge">
            <Icon name="clock" size={14} /> {mission.required_seconds} s minimum
          </span>
          {inProgress && !ready && <span className="badge badge-warn">En cours</span>}
          {ready && <span className="badge badge-success">Prête à valider</span>}
        </div>

        {inProgress && (
          <div className="progress" aria-hidden="true">
            <span style={{ width: `${percent}%` }} />
          </div>
        )}

        <div className="mission-actions">
          {!progress && (
            <button className="btn btn-primary" disabled={busy} onClick={onStart}>
              {busy ? 'Démarrage…' : 'Commencer la mission'}
            </button>
          )}
          {inProgress && !ready && (
            <button className="btn btn-ghost" disabled>
              Validation dans {formatDuration(remainingMs / 1000)}
            </button>
          )}
          {ready && (
            <button className="btn btn-success" disabled={busy} onClick={onComplete}>
              {busy ? 'Validation…' : 'Valider la mission'}
            </button>
          )}
          {inProgress && mission.action_url && (
            <a className="btn btn-ghost" href={mission.action_url} target="_blank" rel="noopener noreferrer">
              Ouvrir le lien
            </a>
          )}
        </div>
      </div>
    </article>
  );
}
