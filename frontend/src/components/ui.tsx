import type { ReactNode } from 'react';
import { isMock, type Resource } from '../api/client';
import { useData } from '../data';
import { Readable } from './kit';
import type { Loaded } from '../lib/hooks';

export function Card({ title, extra, mock, children }: { title?: ReactNode; extra?: ReactNode; mock?: Resource; children: ReactNode }) {
  return (
    <section className="card">
      {(title || extra) && (
        <header>
          <h2>
            {title}
            {mock && isMock(mock) && <span className="tag mock">MOCK DATA</span>}
          </h2>
          {extra}
        </header>
      )}
      {children}
    </section>
  );
}

/** Loading / error / empty handling for any resource. */
export function State<T>({ res, empty, emptyText, children }: {
  res: Loaded<T>;
  empty?: (d: T) => boolean;
  emptyText?: string;
  children: (d: T) => ReactNode;
}) {
  if (res.loading) return <p className="state">Loading…</p>;
    // A feature the backend does not offer is not a failure.
  if (res.data === undefined && res.error?.message.startsWith('This backend has no')) {
    return <p className="state">Not part of this backend. Alerts and Evidence Vault show what it has recorded.</p>;
  }
  if (res.data === undefined) {
    return (
      <p className="state error">
        {res.error?.status === 404 ? 'Not available from the backend yet. ' : ''}
        {res.error?.message}{' '}
        <button onClick={res.reload}>Retry</button>
      </p>
    );
  }
  return (
    <>
      {res.error && (
        <p className="stale">
          Refresh failed; showing data from {res.updatedAt?.toLocaleTimeString()}. {res.error.message}
        </p>
      )}
      {empty?.(res.data) ? <p className="state">{emptyText ?? 'Nothing to show.'}</p> : children(res.data)}
    </>
  );
}

/** Makes "not sent" visibly different from "sent but empty". */
export function Value({ v }: { v: unknown }) {
  if (v === undefined || v === null) return <span className="missing">Not provided</span>;
  if (v === '') return <span className="empty">(empty value)</span>;
  return typeof v === 'object' ? <Readable value={v} /> : <>{String(v)}</>;
}

export function Fields({ rows }: { rows: [string, ReactNode | unknown][] }) {
  return (
    <dl>
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value && typeof value === 'object' && '$$typeof' in value ? (value as unknown as ReactNode) : <Value v={value} />}</dd>
        </div>
      ))}
    </dl>
  );
}

export const Badge = ({ kind, value }: { kind: 'sev' | 'status' | 'conf'; value?: string }) => (
  <span className={`badge ${kind}-${value ?? 'none'}`}>{value?.replace(/_/g, ' ') ?? 'not provided'}</span>
);

export const fmtTime = (t?: string) => {
  if (t === undefined) return undefined;
  const d = new Date(t);
  return t === '' || Number.isNaN(d.getTime()) ? t : d.toLocaleString();
};

export function DeviceLink({ id }: { id?: string }) {
  const { deviceMap, openDevice } = useData();
  if (!id) return <Value v={id} />;
  return (
    <button className="link" onClick={() => openDevice(id)} title={id}>
      {deviceMap.get(id)?.name ?? id}
    </button>
  );
}

export function confidenceText(score?: number, scale?: string) {
  if (score === undefined) return undefined;
  return `${score} (${scale ?? 'scale not documented by backend'})`;
}
