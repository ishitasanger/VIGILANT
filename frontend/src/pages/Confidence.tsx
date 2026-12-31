// Severity and confidence are separate axes. This page places incidents only by
// the labels the backend sends; it never turns a score into a level itself.
import { useState } from 'react';
import { api } from '../api/client';
import { DevDetails, Meter, Tile } from '../components/kit';
import { Badge, Card, Fields, State } from '../components/ui';
import { useData } from '../data';
import { go, useResource } from '../lib/hooks';
import type { Incident } from '../types';

const SEVERITIES = ['critical', 'high', 'medium', 'low'];
const LEVELS = ['low', 'medium', 'high'];
const OTHER = 'not labelled';

export default function ConfidencePage() {
  const { incidents: served, alerts } = useData();
  // Without an incident endpoint, each alert is assessed with its own fields.
  const useAlerts = served.error?.status === 404 && !served.data;
  const incidents: typeof served = !useAlerts ? served : {
    ...alerts,
    data: alerts.data?.map((a): Incident => ({ id: a.id, title: a.title, severity: a.severity, confidence: a.confidence, source_device_id: a.device_id, device_ids: [] })),
  };
  const [picked, setPicked] = useState<string>();
  const ids = useAlerts ? [] : incidents.data?.map((i) => i.id) ?? [];
  // Person 3's evaluation, when present, takes precedence over the incident record.
  const analyses = useResource(ids.length ? `analyses:${ids.join()}` : null, async () => {
    const results = await Promise.allSettled(ids.map(api.analysis));
    return new Map(results.flatMap((r, i) => (r.status === 'fulfilled' ? [[ids[i], r.value] as const] : [])));
  });

  const assess = (i: Incident) => {
    const a = analyses.data?.get(i.id);
    return { severity: a?.severity ?? i.severity, confidence: a?.confidence ?? i.confidence, fromAnalysis: !!a?.confidence };
  };

  return (
    <State res={incidents} empty={(d) => !d.length} emptyText="Nothing to assess yet.">
      {(list) => {
        // With no labels from the backend, the columns are its recorded scores, ungrouped.
        const scores = [...new Set(list.flatMap((i) => assess(i).confidence?.score ?? []))].sort((a, b) => a - b);
        const byScore = !list.some((i) => assess(i).confidence?.level) && scores.length > 0 && scores.length <= 8;
        const columns = byScore ? scores.map(String) : LEVELS;
        const cell = (i: Incident) => {
          const { severity, confidence } = assess(i);
          return [
            SEVERITIES.includes(severity ?? '') ? severity! : OTHER,
            byScore ? (confidence?.score === undefined ? OTHER : String(confidence.score))
              : LEVELS.includes(confidence?.level ?? '') ? confidence!.level! : OTHER,
          ].join('|');
        };
        const rows = [...SEVERITIES, ...(list.some((i) => cell(i).startsWith(OTHER)) ? [OTHER] : [])];
        const cols = [...columns, ...(list.some((i) => cell(i).endsWith(OTHER)) ? [OTHER] : [])];
        const active = list.find((i) => i.id === picked) ?? list[0];
        const { severity, confidence, fromAnalysis } = assess(active);
        return (
          <>
          <div className="notice">Detector confidence scores are not necessarily calibrated probabilities. A score of 90 does not mean a 90% chance that the alert is real.</div>
          <div className="tiles">
            <Tile title="Incidents assessed" value={list.length} />
            <Tile title="Critical or high severity" value={list.filter((i) => ['critical', 'high'].includes(assess(i).severity ?? '')).length} tone="bad" />
            <Tile title="High confidence" value={list.filter((i) => assess(i).confidence?.level === 'high').length} />
            <Tile title="High severity, not high confidence" value={list.filter((i) => ['critical', 'high'].includes(assess(i).severity ?? '') && assess(i).confidence?.level !== 'high').length} note="Worth verifying first" />
          </div>
          <div className="grid2">
            <Card title="Severity × confidence" mock="incidents">
              <p className="origin"><b>Severity</b>: how serious the threat would be. <b>Confidence</b>: how strongly the evidence supports the alert.</p>
              <div className="matrix" style={{ gridTemplateColumns: `90px repeat(${cols.length}, 1fr)` }}>
                <span className="axis">Severity ↓<br />Confidence{byScore ? ' score' : ''} →</span>
                {cols.map((c) => <span key={c} className="axis">{c}</span>)}
                {rows.map((r) => [
                  <span key={r} className="axis">{r}</span>,
                  ...cols.map((c) => (
                    <div key={`${r}|${c}`} className={`cell row-${SEVERITIES.indexOf(r)}`}>
                      {list.filter((i) => cell(i) === `${r}|${c}`).map((i) => (
                        <button key={i.id} className={i.id === active.id ? 'on' : ''} onClick={() => setPicked(i.id)}>{i.id}</button>
                      ))}
                    </div>
                  )),
                ])}
              </div>
            </Card>
            <Card title={`${active.id} assessment`} mock={fromAnalysis ? 'analysis' : useAlerts ? 'alerts' : 'incidents'}
              extra={useAlerts ? undefined : <button onClick={() => go('incidents', { id: active.id })}>Open incident</button>}>
              <p>{active.title}</p>
              <header className="row"><Badge kind="sev" value={severity} /><Badge kind="conf" value={confidence?.level} /></header>
              <Meter title="Confidence score" value={confidence?.score} max={confidence?.score !== undefined && confidence.score <= 1 ? 1 : 100} note={confidence?.scale} />
              <Fields rows={([
                ['Supporting evidence records', confidence?.evidence_count ?? active.evidence_count],
                ['Explanation', confidence?.explanation],
                ['Source of assessment', fromAnalysis ? 'Incident analysis' : useAlerts ? 'Alert record' : 'Incident record'],
              ] as [string, unknown][]).filter(([, x]) => x !== undefined)} />
              {analyses.loading && <p className="state">Loading detailed assessment…</p>}
              {!!confidence?.factors?.length && <><h3>Contributing factors</h3><ul className="readable-list">{confidence.factors.map((f) => <li key={f}>{f}</li>)}</ul></>}
              <DevDetails data={{ severity, confidence }} />
              <button onClick={() => go('evidence', { alert: active.id.replace(/^INC-/, '') })}>View evidence records</button>
            </Card>
          </div>
          <Card title="Confidence compared across incidents">
            <div className="bars">{list.map((i) => {
              const x = assess(i);
              return (
                <button type="button" key={i.id} className={i.id === active.id ? 'on' : ''} onClick={() => setPicked(i.id)}>
                  <span>{i.title} <small>{i.id}</small></span><Badge kind="sev" value={x.severity} />
                  <Meter title="Score" value={x.confidence?.score} max={x.confidence?.score !== undefined && x.confidence.score <= 1 ? 1 : 100} />
                </button>
              );
            })}</div>
          </Card>
          </>
        );
      }}
    </State>
  );
}
