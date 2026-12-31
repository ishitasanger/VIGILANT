// Forms are generated from the backend's own OpenAPI document, so request
// fields are never guessed. Object fields are edited as name/value rows.
import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { label as fieldLabel, PairEditor, type Pair } from './kit';
import { ResultView } from './results';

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

const isObject = (s: Schema) => s.type === 'object' || !!s.properties;

function initial(f: Field, preset?: string): string {
  if (preset !== undefined) return preset;
  const d = f.schema.default;
  return d === undefined || d === null || typeof d === 'object' ? '' : String(d);
}

/** Typed values matter: the graph only marks a link observed when `success` is a real boolean. */
function fromPairs(pairs: Pair[], keepText: boolean) {
  return Object.fromEntries(pairs.filter((p) => p.key.trim()).map((p) => {
    const v = p.value.trim();
    const typed = keepText ? p.value : v === 'true' ? true : v === 'false' ? false : v !== '' && String(Number(v)) === v ? Number(v) : p.value;
    return [p.key.trim(), typed];
  }));
}

function coerce(f: Field, text: string): unknown {
  if (f.schema.type === 'integer' || f.schema.type === 'number') {
    if (Number.isNaN(Number(text))) throw new Error(`${fieldLabel(f.name)}: enter a number`);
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
  const [objects, setObjects] = useState<Record<string, Pair[]>>({});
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
    setValues(Object.fromEntries(spec.fields.map((f) => [f.name, initial(f, preset[f.name])])));
    setObjects({});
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
        if (isObject(f.schema)) {
          body[f.name] = fromPairs(objects[f.name] ?? [], f.name === 'headers');
          continue;
        }
        const text = values[f.name] ?? '';
        if (text === '') {
          if (f.required) throw new Error(`${fieldLabel(f.name)} is required`);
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
      {spec.fields.map((f) => isObject(f.schema) ? (
        <div className="field" key={f.name}>
          <span>{fieldLabel(f.name)}</span>
          <PairEditor pairs={objects[f.name] ?? []} onChange={(p) => setObjects((o) => ({ ...o, [f.name]: p }))} />
        </div>
      ) : (
        <label key={f.name}>
          <span>{fieldLabel(f.name)}{f.required && ' *'}</span>
          {f.schema.enum || f.schema.type === 'boolean' ? (
            <select value={values[f.name] ?? ''} onChange={(e) => set(f.name, e.target.value)}>
              <option value="">—</option>
              {(f.schema.enum ?? ['true', 'false']).map((o: unknown) => <option key={String(o)}>{String(o)}</option>)}
            </select>
          ) : (
            <input type={f.schema.type === 'integer' || f.schema.type === 'number' ? 'number' : 'text'}
              value={values[f.name] ?? ''} onChange={(e) => set(f.name, e.target.value)} />
          )}
        </label>
      ))}
      <div><button className="primary" disabled={busy}>{busy ? 'Sending…' : label}</button></div>
      {error && <p className="state error">{error}</p>}
      {result && <ResultView data={result.data} />}
    </form>
  );
}
