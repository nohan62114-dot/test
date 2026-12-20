import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { Icon, formatPoints } from './ui.jsx';

const LINKS = [
  { to: '/dashboard', label: 'Accueil', icon: 'dashboard' },
  { to: '/missions', label: 'Missions', icon: 'missions' },
  { to: '/leaderboard', label: 'Classement', icon: 'trophy' },
  { to: '/profile', label: 'Profil', icon: 'user' },
];

const ADMIN_LINK = { to: '/admin', label: 'Admin', icon: 'shield' };

export function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark">C</span>
      <span>CASHGEN</span>
    </div>
  );
}

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const links = user.role === 'admin' ? [...LINKS, ADMIN_LINK] : LINKS;

  const onLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Brand />
        <nav className="side-nav" aria-label="Navigation principale">
          {links.map((link) => (
            <NavLink key={link.to} to={link.to} className="nav-link">
              <Icon name={link.icon} />
              <span>{link.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-user card">
          <div className="avatar">{user.pseudonym.charAt(0).toUpperCase()}</div>
          <div className="grow">
            <strong className="truncate">{user.pseudonym}</strong>
            <div className="small muted">{formatPoints(user.points_balance)} pts</div>
          </div>
        </div>
        <button className="btn btn-ghost btn-block" onClick={onLogout}>
          <Icon name="logout" size={18} />
          Se déconnecter
        </button>
      </aside>

      <div className="content">
        <header className="mobile-top">
          <Brand />
          <span className="pill">
            <Icon name="coins" size={16} />
            {formatPoints(user.points_balance)} pts
          </span>
        </header>

        <main className="main">
          <Outlet />
        </main>
      </div>

      <nav className="mobile-nav" aria-label="Navigation mobile">
        {links.map((link) => (
          <NavLink key={link.to} to={link.to} className="m-link">
            <Icon name={link.icon} size={22} />
            <span>{link.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
