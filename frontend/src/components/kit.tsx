// Presentation building blocks. They format backend values; they never invent them.
import { useState, type ReactNode } from 'react';

const ACRONYMS: Record<string, string> = { id: 'ID', ip: 'IP', url: 'URL', ai: 'AI', xss: 'XSS', sql: 'SQL', sha256: 'SHA-256', http: 'HTTP', owasp: 'OWASP' };
export const label = (key: string) =>
  key.split('_').map((w, i) => ACRONYMS[w.toLowerCase()] ?? (i ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())).join(' ');
/** RESTRICT_ACCESS -> Restrict access. Other text is returned untouched. */
export const words = (v: string) => (/^[A-Z0-9]+(_[A-Z0-9]+)*$/.test(v) ? label(v) : v);

const GOOD = ['valid', 'verified', 'approved', 'auto_recommend', 'blocked', 'restricted', 'isolated', 'yes'];
const BAD = ['tampered_or_missing_hash', 'failed', 'reject', 'rejected', 'not_blocked', 'not_restricted', 'not_isolated'];
const toneOf = (v: string) => {
  const k = v.toLowerCase().replace(/ /g, '_');
  return GOOD.includes(k) ? 'good' : BAD.includes(k) ? 'bad' : 'warn';
};

/** A status with an icon, so colour is never the only signal. */
export function Flag({ value, tone, children }: { value?: string; tone?: 'good' | 'bad' | 'warn'; children?: ReactNode }) {
  if (!value && !children) return <span className="missing">Not provided</span>;
  const t = tone ?? toneOf(value!);
  return <span className={`flag ${t}`}><i aria-hidden="true">{t === 'good' ? '✓' : t === 'bad' ? '✕' : '!'}</i>{children ?? words(value!)}</span>;
}

export function Meter({ title, value, max = 100, tone = 'accent', note }: { title: string; value?: number; max?: number; tone?: string; note?: ReactNode }) {
  return (
    <div className="meter">
      <div><span>{title}</span><b>{value ?? '—'}{value !== undefined && <small> / {max}</small>}</b></div>
      <div className="meter-track" role="meter" aria-label={title} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
        <i className={tone} style={{ width: `${Math.max(0, Math.min(100, ((value ?? 0) / max) * 100))}%` }} />
      </div>
      {note && <small>{note}</small>}
    </div>
  );
}

export function Tile({ title, value, tone, note }: { title: string; value: ReactNode; tone?: string; note?: ReactNode }) {
  return <div className={`tile ${tone ?? ''}`}><span>{title}</span><b>{value}</b>{note && <small>{note}</small>}</div>;
}

export function Hash({ value }: { value?: string | null }) {
  const [copied, setCopied] = useState('');
  if (!value) return <span className="missing">No hash stored</span>;
  const copy = () => (navigator.clipboard?.writeText(value) ?? Promise.reject())
    .then(() => setCopied('Copied'), () => setCopied('Copy failed'));
  return (
    <span className="hash">
      <code title={value}>{value.slice(0, 12)}…{value.slice(-8)}</code>
      <button type="button" onClick={copy} onBlur={() => setCopied('')} aria-label="Copy full SHA-256 hash">{copied || 'Copy'}</button>
    </span>
  );
}

/** Readable rendering of any value, for shapes without a dedicated view. */
export function Readable({ value }: { value: unknown }): ReactNode {
  if (value === null || value === undefined) return <span className="missing">Not provided</span>;
  if (value === '') return <span className="empty">(empty value)</span>;
  if (typeof value === 'boolean') return <Flag tone={value ? 'good' : 'warn'}>{value ? 'Yes' : 'No'}</Flag>;
  if (typeof value !== 'object') return <>{words(String(value))}</>;
  const entries = Object.entries(value as object);
  if (!entries.length) return <span className="missing">None</span>;
  if (Array.isArray(value)) return <ul className="readable-list">{value.map((v, i) => <li key={i}><Readable value={v} /></li>)}</ul>;
  return <dl>{entries.map(([k, v]) => <div key={k}><dt>{label(k)}</dt><dd><Readable value={v} /></dd></div>)}</dl>;
}

function flatten(v: unknown, path: string, out: [string, string][]) {
  if (v && typeof v === 'object' && Object.keys(v).length) {
    for (const [k, x] of Object.entries(v)) flatten(x, path ? `${path} › ${Array.isArray(v) ? Number(k) + 1 : k}` : k, out);
  } else out.push([path, v === null || v === undefined ? '—' : typeof v === 'object' ? 'none' : String(v)]);
  return out;
}

/** Optional, collapsed: every field the backend returned, as a two-column table. */
export function DevDetails({ data }: { data: unknown }) {
  return (
    <details className="dev">
      <summary>Developer details</summary>
      <table><tbody>{flatten(data, '', []).map(([k, v]) => <tr key={k}><th scope="row">{k}</th><td>{v}</td></tr>)}</tbody></table>
    </details>
  );
}

export interface Pair { key: string; value: string }

/** Name/value rows instead of a hand-typed object. */
export function PairEditor({ pairs, onChange }: { pairs: Pair[]; onChange: (p: Pair[]) => void }) {
  const edit = (i: number, patch: Partial<Pair>) => onChange(pairs.map((p, n) => (n === i ? { ...p, ...patch } : p)));
  return (
    <div className="pairs">
      {pairs.map((p, i) => (
        <div key={i}>
          <input value={p.key} placeholder="Name" aria-label="Field name" onChange={(e) => edit(i, { key: e.target.value })} />
          <input value={p.value} placeholder="Value" aria-label="Field value" onChange={(e) => edit(i, { value: e.target.value })} />
          <button type="button" aria-label="Remove field" onClick={() => onChange(pairs.filter((_, n) => n !== i))}>✕</button>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...pairs, { key: '', value: '' }])}>+ Add field</button>
    </div>
  );
}
