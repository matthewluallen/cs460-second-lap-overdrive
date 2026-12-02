// Classroom data: per-car identity, a lap-time leaderboard, and a student test log so
// students can record their own observations as they test cars. Pure (no DOM/storage);
// the app wires persistence and UI. Nothing here marks a capability "accepted" — the
// test log produces CANDIDATE evidence only; acceptance stays code-committed in
// capabilities.mjs after instructor review.

// A physical car is identified by its Bluetooth device id when present (stable per
// browser, and distinct even when two cars share a model). Simulated/legacy cars with
// no device id fall back to their driver slot. The student label is "who is whose".
export function carIdentity(driver) {
  const car = driver?.car, t = car?.transport;
  const deviceId = typeof t?.id === 'string' && t.id ? t.id : null;
  return {
    key: deviceId ?? ('slot:' + (driver?.id ?? '?')),
    deviceId, slot: driver?.id ?? null,
    model: car?.model ?? null, modelName: car?.name ?? null,
    firmware: car?.version ?? null,
    label: str(driver?.studentLabel) || null
  };
}

const str = v => (typeof v === 'string' ? v.trim() : '');

// Globally-unique key for the shared class board. A real car's Bluetooth device id is
// already unique; a simulator/no-id car's local key ("slot:N") is NOT unique across
// browsers, so it is namespaced with a per-browser clientId to stop two students'
// sim cars from overwriting each other on the board.
export function boardKey(identity, clientId) {
  if (identity && identity.deviceId) return identity.deviceId;
  const base = (identity && identity.key) || 'slot:?';
  return (clientId ? clientId + ':' : '') + base;
}

// results: [{key, label, modelName, firmware, bestLapMs, laps, at}]. Best lap per car
// identity (not per model), so two same-model cars are ranked separately. Ties share a
// rank. Each row keeps the label from its best run so "who is whose" is visible.
export function buildLeaderboard(results = []) {
  const byKey = new Map();
  for (const r of Array.isArray(results) ? results : []) {
    if (!r || !r.key || !(Number(r.bestLapMs) > 0)) continue;
    const cur = byKey.get(r.key);
    if (!cur || r.bestLapMs < cur.bestLapMs) byKey.set(r.key, {
      key: r.key, label: str(r.label) || null, modelName: r.modelName ?? null,
      firmware: r.firmware ?? null, bestLapMs: r.bestLapMs, laps: Number(r.laps) || 0, at: r.at ?? null
    });
  }
  const rows = [...byKey.values()].sort((a, b) => a.bestLapMs - b.bestLapMs);
  let rank = 0, prev = null;
  return rows.map((r, i) => { if (prev === null || r.bestLapMs > prev) rank = i + 1; prev = r.bestLapMs;
    return {rank, ...r, bestLapS: Math.round(r.bestLapMs) / 1000}; });
}

export const TEST_STAGES = Object.freeze(['connect', 'forward-300', 'steering-300', 'curve-assist', 'race', 'power-zone']);
export const OUTCOMES = Object.freeze(['moved', 'shifted', 'stopped-ok', 'cancelled', 'off-track', 'no-telemetry', 'other']);
const CLEAN = Object.freeze(new Set(['moved', 'shifted', 'stopped-ok']));

// A single student observation while testing a car. Unknown fields are normalised to
// null so a log is always well-formed for export.
export function makeTestEntry(fields = {}) {
  return {
    at: Number.isFinite(fields.at) ? fields.at : Date.now(),
    key: fields.key ?? null, deviceId: fields.deviceId ?? null, slot: fields.slot ?? null,
    label: str(fields.label) || null, model: fields.model ?? null, modelName: str(fields.modelName) || null,
    firmware: fields.firmware ?? null,
    stage: TEST_STAGES.includes(fields.stage) ? fields.stage : null,
    control: str(fields.control) || null,
    speed: Number.isFinite(fields.speed) ? fields.speed : null,
    outcome: OUTCOMES.includes(fields.outcome) ? fields.outcome : null,
    notes: str(fields.notes).slice(0, 500) || null,
    traceId: fields.traceId ?? null
  };
}

export function validateTestEntry(e = {}) {
  const errors = [];
  if (!e.key) errors.push('car identity (connect a car first)');
  if (!e.label) errors.push('student name');            // who is whose
  if (!e.stage) errors.push('stage');
  if (!e.outcome) errors.push('what happened');
  return {ok: errors.length === 0, errors};
}

// Aggregate a log into a per-car summary. Produces CANDIDATE findings only: a clean
// stage needs >= minClean clean observations with no bad outcome at that stage; the
// candidate top speed is the highest speed with a clean observation and no worse
// outcome at an equal-or-lower speed. Never emits "accepted".
export function summarizeTestLog(entries = [], {minClean = 2} = {}) {
  const byKey = new Map();
  for (const e of Array.isArray(entries) ? entries : []) {
    if (!e?.key) continue;
    if (!byKey.has(e.key)) byKey.set(e.key, []);
    byKey.get(e.key).push(e);
  }
  const cars = [...byKey.entries()].map(([key, log]) => {
    const latest = log.reduce((a, b) => (b.at ?? 0) >= (a.at ?? 0) ? b : a, log[0]);
    const stages = {};
    for (const stage of TEST_STAGES) {
      const at = log.filter(e => e.stage === stage);
      const clean = at.filter(e => CLEAN.has(e.outcome));
      const bad = at.filter(e => e.outcome && !CLEAN.has(e.outcome));
      stages[stage] = {observations: at.length, clean: clean.length, bad: bad.length,
        candidate: clean.length >= minClean && bad.length === 0};
    }
    // Candidate top speed: highest clean speed with no bad outcome at any <= speed.
    const speeds = log.filter(e => Number.isFinite(e.speed)).map(e => e.speed);
    let candidateTopSpeed = null;
    for (const s of [...new Set(speeds)].sort((a, b) => b - a)) {
      const atOrBelow = log.filter(e => Number.isFinite(e.speed) && e.speed <= s);
      const cleanAtS = log.some(e => e.speed === s && CLEAN.has(e.outcome));
      const badBelow = atOrBelow.some(e => e.outcome && !CLEAN.has(e.outcome));
      if (cleanAtS && !badBelow) { candidateTopSpeed = s; break; }
    }
    return {key, label: latest.label ?? null, modelName: latest.modelName ?? null,
      firmware: latest.firmware ?? null, observations: log.length, stages, candidateTopSpeed,
      note: 'Candidate evidence from student tests; an instructor confirms before it becomes accepted in capabilities.mjs.'};
  });
  return {cars, totalEntries: (Array.isArray(entries) ? entries : []).length};
}
