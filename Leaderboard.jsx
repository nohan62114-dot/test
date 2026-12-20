import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Alert, Loader, Pagination, formatPoints } from '../components/ui.jsx';

export default function Leaderboard() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setData(null);
    api
      .get(`/leaderboard?page=${page}&pageSize=10`)
      .then(setData)
      .catch((err) => setError(err.message));
  }, [page]);

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Classement</h1>
          <p className="muted">Les joueurs les plus riches en points virtuels.</p>
        </div>
        {data && (
          <div className="card me-card">
            <span className="muted small">Votre position</span>
            <strong>
              #{formatPoints(data.me.rank)} <span className="muted">· {formatPoints(data.me.points)} pts</span>
            </strong>
          </div>
        )}
      </header>

      <Alert>{error}</Alert>
      {!data && !error && <Loader />}

      {data && (
        <>
          <div className="card list ranking">
            {data.items.length === 0 && <p className="muted empty">Aucun joueur pour le moment.</p>}
            {data.items.map((row) => (
              <div className={`list-row${row.isMe ? ' is-me' : ''}`} key={row.rank}>
                <span className={`rank${row.rank <= 3 ? ' top' : ''}`}>{row.rank}</span>
                <div className="grow">
                  <strong className="truncate">{row.pseudonym}</strong>
                  {row.isMe && <span className="badge badge-violet">Vous</span>}
                </div>
                <span className="amount">{formatPoints(row.points)} pts</span>
              </div>
            ))}
          </div>
          <Pagination page={data.page} totalPages={data.totalPages} onChange={setPage} />
        </>
      )}
    </div>
  );
}
