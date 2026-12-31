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

const PAGES: [string, string][] = [
  ['dashboard', 'Dashboard'], ['network', 'Network'], ['paths', 'Attack paths'], ['blast', 'Blast radius'],
  ['lab', 'Lab'], ['evidence', 'Evidence Vault'], ['confidence', 'Confidence'], ['incidents', 'Incidents & response'],
];

class ErrorBoundary extends Component<{ children: ReactNode }, { error?: Error }> {
  state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    return this.state.error ? <p className="state error">This view failed to render: {this.state.error.message}</p> : this.props.children;
  }
}

export default function App() {
  const { page, params } = useRoute();
  const [device, setDevice] = useState<string>();
  const close = useCallback(() => setDevice(undefined), []);
  useEffect(() => close(), [page, close]);

  return (
    <DataProvider openDevice={setDevice}>
      <nav>
        <strong>DOOMSDAY SENTINEL</strong>
        {PAGES.map(([id, label]) => <a key={id} href={`#/${id}`} className={page === id ? 'on' : ''}>{label}</a>)}
      </nav>
      {mockedResources.length > 0 && (
        <div className="mockbar">
          DEVELOPMENT MOCK DATA – NOT REAL SECURITY OBSERVATIONS. Mocked: {mockedResources.join(', ')}.
        </div>
      )}
      <main>
        {/* Keyed by page only, so filters survive parameter changes. */}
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
      </main>
      {device && <DevicePanel id={device} onClose={close} />}
    </DataProvider>
  );
}
