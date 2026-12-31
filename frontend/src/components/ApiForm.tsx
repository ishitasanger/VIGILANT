// Forms are generated from the backend's own OpenAPI document, so request
// fields are never guessed. Results are shown exactly as the backend returns them.
import { useEffect, useState, type ReactNode } from 'react';
import { api } from '../api/client';
import { go } from '../lib/hooks';

type Schema = Record<string, any>;
interface Field { name: string; where: 'body' | 'query' | 'path'; schema: Schema; required: boolean }

function resolve(s: Schema | undefined, doc: Schema, depth = 0): Schema {
  if (!s || depth > 6) return {};
  if (s.$ref) return resolve(s.$ref.split('/').slice(1).reduce((o: any, k: string) => o?.[k], doc), doc, depth + 1);
  const union = s.anyOf ?? s.oneOf; // FastAPI writes Optional[X] as anyOf [X, null]
  if (union) return { ...resolve(union.find((x: Schema) => x.type !== 'null'), doc, depth + 1), default: s.default };
  if (s.allOf?.length === 1) return resolve(s.allOf[0], doc, depth + 1);
  return s;
}

/** Empty JSON shape of a nested schema, to be filled in by the user. */
function skeleton(s: Schema, doc: Schema, depth = 0): unknown {
  const r = resolve(s, doc);
  if (r.default !== undefined && r.default !== null) return r.default;
  if (r.properties && depth < 4) return Object.fromEntries(Object.entries(r.properties).map(([k, v]) => [k, skeleton(v as Schema, doc, depth + 1)]));
  if (r.type === 'array') return [];
  if (r.type === 'object') return {};
  if (r.enum) return r.enum[0];
  if (r.type === 'number' || r.type === 'integer') return 0;
  if (r.type === 'boolean') return false;
  return '';
}

const isJson = (s: Schema) => s.type === 'object' || s.type === 'array' || !!s.properties || !s.type && !s.enum;

export function describe(doc: Schema, path: string, doc_op = doc.paths?.[path]?.post) {
  if (!doc_op) return undefined;
  const fields: Field[] = (doc_op.parameters ?? [])
    .filter((p: Schema) => p.in === 'query' || p.in === 'path')
    .map((p: Schema) => ({ name: p.name, where: p.in, required: !!p.required, schema: resolve(p.schema, doc) }));
  const raw = doc_op.requestBody?.content?.['application/json']?.schema;
  let whole = false;
  if (raw) {
    const body = resolve(raw, doc);
    if (body.properties) {
      for (const [name, s] of Object.entries(body.properties)) {
        fields.push({ name, where: 'body', required: body.required?.includes(name) ?? false, schema: resolve(s as Schema, doc) });
      }
    } else {
      whole = true;
      fields.push({ name: 'body', where: 'body', required: true, schema: body });
    }
  }
  return { fields, whole };
}

function initial(f: Field, doc: Schema, preset?: string): string {
  if (preset !== undefined) return preset;
  const d = f.schema.default;
  if (isJson(f.schema)) return f.required ? JSON.stringify(skeleton(f.schema, doc), null, 2) : '';
  return d === undefined || d === null ? '' : String(d);
}

function coerce(f: Field, text: string): unknown {
  if (isJson(f.schema)) {
    try { return JSON.parse(text); } catch { throw new Error(`${f.name}: not valid JSON`); }
  }
  if (f.schema.type === 'integer' || f.schema.type === 'number') {
    if (Number.isNaN(Number(text))) throw new Error(`${f.name}: not a number`);
    return Number(text);
  }
  if (f.schema.type === 'boolean') return text === 'true';
  return text;
}

export function ApiForm({ path, label, preset = {}, onDone }: {
  path: string; label: string;
  /** Values filled in from context, e.g. alert_id. */
  preset?: Record<string, string>;
  onDone?: () => void;
}) {
  const [doc, setDoc] = useState<Schema>();
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ data: unknown }>();
  const [tick, setTick] = useState(0);
  const presetKey = JSON.stringify(preset);

  useEffect(() => {
    let live = true;
    api.openapi().then((d) => live && (setDoc(d as Schema), setError('')), (e) => live && setError(e.message));
    return () => { live = false; };
  }, [tick]);

  const spec = doc && describe(doc, path);

  useEffect(() => {
    if (!doc || !spec) return;
    setValues(Object.fromEntries(spec.fields.map((f) => [f.name, initial(f, doc, preset[f.name])])));
    setResult(undefined);
  }, [doc, path, presetKey]);

  if (!doc) {
    return error
      ? <p className="state error">Cannot read the backend's API description: {error} <button onClick={() => setTick(tick + 1)}>Retry</button></p>
      : <p className="state">Loading request fields…</p>;
  }
  if (!spec) return <p className="state">The backend does not list POST {path}.</p>;

  const submit = async (e: { preventDefault(): void }) => {
    e.preventDefault();
    if (busy) return;
    setError('');
    setResult(undefined);
    setBusy(true);
    try {
      let url = path;
      const query = new URLSearchParams();
      let body: any = spec.fields.some((f) => f.where === 'body') ? {} : undefined;
      for (const f of spec.fields) {
        const text = values[f.name] ?? '';
        if (text === '') {
          if (f.required) throw new Error(`${f.name} is required`);
          continue;
        }
        if (f.where === 'path') url = url.replace(`{${f.name}}`, encodeURIComponent(text));
        else if (f.where === 'query') query.set(f.name, text);
        else if (spec.whole) body = coerce(f, text);
        else body[f.name] = coerce(f, text);
      }
      const data = await api.post(query.size ? `${url}?${query}` : url, body);
      setResult({ data });
      onDone?.();
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  };
  const set = (name: string, v: string) => setValues((old) => ({ ...old, [name]: v }));

  return (
    <form onSubmit={submit} className="apiform">
      {spec.fields.map((f) => (
        <label key={f.name}>
          <span>{f.name}{f.required && ' *'}</span>
          {f.schema.enum || f.schema.type === 'boolean' ? (
            <select value={values[f.name] ?? ''} onChange={(e) => set(f.name, e.target.value)}>
              <option value="">—</option>
              {(f.schema.enum ?? ['true', 'false']).map((o: unknown) => <option key={String(o)}>{String(o)}</option>)}
            </select>
          ) : isJson(f.schema) ? (
            <textarea rows={Math.min(12, (values[f.name] ?? '').split('\n').length + 1)} placeholder="JSON"
              value={values[f.name] ?? ''} onChange={(e) => set(f.name, e.target.value)} />
          ) : (
            <input value={values[f.name] ?? ''} onChange={(e) => set(f.name, e.target.value)} />
          )}
        </label>
      ))}
      <div><button className="primary" disabled={busy}>{busy ? 'Sending…' : label}</button> <small>POST {path}</small></div>
      {error && <p className="state error">{error}</p>}
      {result && <Result data={result.data} />}
    </form>
  );
}

function Tree({ v }: { v: unknown }): ReactNode {
  if (v === null || v === undefined) return <span className="missing">null</span>;
  if (v === '') return <span className="empty">(empty value)</span>;
  if (typeof v !== 'object') return <>{String(v)}</>;
  const entries = Object.entries(v as object);
  if (!entries.length) return <span className="missing">none</span>;
  return (
    <dl className="tree">
      {entries.map(([k, x]) => <div key={k}><dt>{Array.isArray(v) ? Number(k) + 1 : k}</dt><dd><Tree v={x} /></dd></div>)}
    </dl>
  );
}

/** Alert ids and execution status anywhere in a response. */
export function scan(v: unknown, out = { ids: new Set<string>(), execution: new Set<string>() }) {
  if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v)) {
      if (k === 'alert_id' && x !== null && x !== undefined) out.ids.add(String(x));
      else if (k === 'alert_ids' && Array.isArray(x)) x.forEach((i) => out.ids.add(String(i)));
      else if (k === 'execution_status') out.execution.add(String(x));
      else if ((k === 'alerts' || k.endsWith('_alerts')) && Array.isArray(x) && typeof x[0] === 'string') x.forEach((i) => out.ids.add(String(i)));
      else scan(x, out);
    }
  }
  return out;
}

export function Result({ data }: { data: unknown }) {
  const { ids, execution } = scan(data);
  return (
    <div className="result">
      <p><b>Backend response</b></p>
      {[...execution].map((s) => (
        <p key={s} className="notice">Execution status: <b>{s}</b>{s === 'NOT_EXECUTED' && ' — no response action has been carried out.'}</p>
      ))}
      {ids.size > 0 && (
        <p>Evidence for alert: {[...ids].map((id) => <button type="button" key={id} className="link" onClick={() => go('evidence', { alert: id })}>{id}</button>)}</p>
      )}
      <Tree v={data} />
    </div>
  );
}
