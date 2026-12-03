import { NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import Dashboard from './pages/Dashboard';
import Resources from './pages/Resources';
import ResourceEdit from './pages/ResourceEdit';
import Questions from './pages/Questions';
import QuestionEdit from './pages/QuestionEdit';
import Planner from './pages/Planner';
import SettingsPage from './pages/Settings';
import { useStore } from './store/store';

const NAV = [
  { to: '/', label: 'Dashboard', icon: '◧', end: true },
  { to: '/resources', label: 'Resources', icon: '▤' },
  { to: '/questions', label: 'Questions', icon: '✎' },
  { to: '/planner', label: 'Planner', icon: '☑' },
  { to: '/settings', label: 'Settings', icon: '⚙' },
];

function SyncBadge() {
  const { syncState, syncNow } = useStore();
  const map = {
    off: ['Local only', 'muted'],
    'signed-out': ['Sign in to sync', 'warn'],
    syncing: ['Syncing…', 'info'],
    ok: ['Synced', 'good'],
    error: ['Sync error', 'bad'],
  } as const;
  const [label, tone] = map[syncState.status];
  return (
    <button
      className={'sync-badge ' + tone}
      onClick={() => void syncNow()}
      title={syncState.status === 'error' ? syncState.message : 'Tap to sync now'}
    >
      <span className="sync-dot" /> {label}
    </button>
  );
}

export default function App() {
  const loc = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [loc.pathname]);
  return (
    <div className="shell">
      <aside className="sidebar no-print">
        <div className="brand">
          <img src={import.meta.env.BASE_URL + 'favicon.svg'} alt="" width={32} height={32} />
          <div>
            <strong>VCE Study Hub</strong>
            <small>Chem · Spec · Latin · English</small>
          </div>
        </div>
        <nav>
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}>
              <span className="nav-icon" aria-hidden>
                {n.icon}
              </span>
              {n.label}
            </NavLink>
          ))}
        </nav>
        <SyncBadge />
      </aside>

      <header className="topbar no-print">
        <div className="brand small">
          <img src={import.meta.env.BASE_URL + 'favicon.svg'} alt="" width={26} height={26} />
          <strong>VCE Study Hub</strong>
        </div>
        <SyncBadge />
      </header>

      <main className="content">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/resources" element={<Resources />} />
          <Route path="/resources/:id" element={<ResourceEdit />} />
          <Route path="/questions" element={<Questions />} />
          <Route path="/questions/:id" element={<QuestionEdit />} />
          <Route path="/planner" element={<Planner />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Dashboard />} />
        </Routes>
      </main>

      <nav className="bottom-nav no-print" aria-label="Main">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => 'bn-link' + (isActive ? ' active' : '')}>
            <span className="nav-icon" aria-hidden>
              {n.icon}
            </span>
            <span>{n.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
