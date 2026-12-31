import { Component, useCallback, useEffect, useState, type ReactNode } from 'react';
import { mockedResources } from './api/client';
import DevicePanel from './components/DevicePanel';
import { DataProvider } from './data';
import { useRoute } from './lib/hooks';
import ConfidencePage from './pages/Confidence';
import Dashboard from './pages/Dashboard';
import EvidencePage from './pages/Evidence';
import { AttackPaths, BlastRadius } from './pages/Exposure';
import Incidents from './pages/Incidents';
import Lab from './pages/Lab';
import Network from './pages/Network';

const PAGES = [
  { id: 'dashboard', label: 'Overview', group: 'Monitor', icon: '◫', description: 'Security posture and recent activity' },
  { id: 'network', label: 'Network map', group: 'Monitor', icon: '◎', description: 'Devices and communication relationships' },
  { id: 'paths', label: 'Attack paths', group: 'Investigate', icon: '⌁', description: 'Potential routes to reachable assets' },
  { id: 'blast', label: 'Blast radius', group: 'Investigate', icon: '◉', description: 'Estimated exposure from a source device' },
  { id: 'incidents', label: 'Incidents & response', group: 'Respond', icon: '⚑', description: 'Review alerts and evaluate response options' },
  { id: 'evidence', label: 'Evidence vault', group: 'Respond', icon: '▤', description: 'Review supporting records and integrity' },
  { id: 'confidence', label: 'Confidence matrix', group: 'Respond', icon: '▦', description: 'Severity and confidence are separate measures' },
  { id: 'lab', label: 'Security lab', group: 'Tools', icon: '⌘', description: 'Run controlled security test scenarios' },
] as const;

class ErrorBoundary extends Component<{ children: ReactNode }, { error?: Error }> {
  state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() {
    return this.state.error
      ? <section className="fatal-error"><b>This view could not be displayed</b><p>{this.state.error.message}</p></section>
      : this.props.children;
  }
}

export default function App() {
  const { page, params } = useRoute();
  const [device, setDevice] = useState<string>();
  const [mobileOpen, setMobileOpen] = useState(false);
  const close = useCallback(() => setDevice(undefined), []);
  useEffect(() => close(), [page, close]);
  useEffect(() => setMobileOpen(false), [page]);
  const active = PAGES.find((item) => item.id === page) ?? PAGES[0];
  const groups = [...new Set(PAGES.map((item) => item.group))];

  return (
    <DataProvider openDevice={setDevice}>
      <div className="app-shell">
        <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
          <a className="brand" href="#/dashboard" aria-label="Doomsday Sentinel overview">
            <span className="brand-mark">V</span>
            <span><b>VIGILANT</b><small>DOOMSDAY SENTINEL</small></span>
          </a>
          <div className="sidebar-caption">SECURITY WORKSPACE</div>
          {groups.map((group) => (
            <div className="nav-group" key={group}>
              <div className="nav-heading">{group}</div>
              {PAGES.filter((item) => item.group === group).map((item) => (
                <a key={item.id} href={`#/${item.id}`} className={`nav-link ${page === item.id ? 'active' : ''}`}>
                  <span className="nav-icon">{item.icon}</span><span>{item.label}</span>
                  {page === item.id && <span className="nav-indicator" />}
                </a>
              ))}
            </div>
          ))}
          <div className="sidebar-foot"><span className="pulse-dot" /> Local analysis workspace <small>Analyst console · v1.1</small></div>
        </aside>
        {mobileOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
        <div className="main-column">
          <header className="topbar">
            <button className="mobile-menu" aria-label="Open navigation" onClick={() => setMobileOpen((v) => !v)}>☰</button>
            <div className="breadcrumb">Workspace <span>/</span> <b>{active.label}</b></div>
            <div className="topbar-right"><span className="local-chip"><span className="pulse-dot" /> Local backend</span><span className="topbar-divider" /><span className="analyst-avatar">A</span><span className="analyst-label">Analyst</span></div>
          </header>
          {mockedResources.length > 0 && (
            <div className="mockbar">DEVELOPMENT MOCK DATA — NOT REAL SECURITY OBSERVATIONS. Mocked: {mockedResources.join(', ')}.</div>
          )}
          <main className="workspace">
            <div className="page-heading"><div><div className="eyebrow">VIGILANT / {active.group.toUpperCase()}</div><h1>{active.label}</h1><p>{active.description}</p></div><div className="page-heading-mark">{active.icon}</div></div>
            <ErrorBoundary key={page}>
              {page === 'network' ? <Network />
                : page === 'paths' ? <AttackPaths params={params} />
                : page === 'blast' ? <BlastRadius params={params} />
                : page === 'lab' ? <Lab />
                : page === 'evidence' ? <EvidencePage params={params} />
                : page === 'confidence' ? <ConfidencePage />
                : page === 'incidents' ? <Incidents params={params} />
                : <Dashboard />}
            </ErrorBoundary>
            <footer className="workspace-footer"><span>DOOMSDAY SENTINEL · VIGILANT</span><span>Evidence-driven security intelligence · Local environment</span></footer>
          </main>
        </div>
        {device && <DevicePanel id={device} onClose={close} />}
      </div>
    </DataProvider>
  );
}
