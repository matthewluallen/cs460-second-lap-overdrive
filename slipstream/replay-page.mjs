// Trace replay viewer. Loads a saved Slipstream trace, lets you scrub/play, and shows
// each car's reconstructed telemetry and a timeline of lane requests, cancellations,
// off-track events and markers. Read-only; reuses the real decoder via replay.mjs.
import {decodeTrace, carStateAt, replayTimeline} from './replay.mjs';

const $ = id => document.getElementById(id);
let decoded = null, timeline = [], duration = 0, t = 0, playing = false, lastTick = 0;

const num = (v, suffix = '') => Number.isFinite(v) ? v + suffix : '—';
const mm = v => Number.isFinite(v) ? v.toFixed(1) + ' mm' : '—';
const KIND = {'lane-request': 'lane request', 'offset-set': 'offset set', cancelled: 'CANCELLED', 'off-track': 'OFF TRACK', collision: 'collision', marker: 'log'};

$('file').onchange = async e => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  try {
    const trace = JSON.parse(await file.text());
    decoded = decodeTrace(trace); timeline = replayTimeline(decoded); duration = decoded.duration;
    t = 0; $('scrub').max = String(duration); $('scrub').value = '0'; $('scrub').disabled = false; $('play').disabled = false;
    $('meta').textContent = `${decoded.source} · recorded ${decoded.recorded || 'unknown'} · ${decoded.cars.length} car(s) · ${Math.round(duration)} ms · ${timeline.length} events`;
    $('status').textContent = '';
    render();
  } catch (err) { $('status').textContent = 'Could not read trace: ' + (err?.message || err); decoded = null; $('play').disabled = true; $('scrub').disabled = true; }
};
$('scrub').oninput = () => { t = Number($('scrub').value); render(); };
$('play').onclick = () => {
  if (!decoded) return;
  playing = !playing; $('play').textContent = playing ? 'Pause' : 'Play';
  if (playing) { if (t >= duration) t = 0; lastTick = performance.now(); loop(); }
};
function loop() {
  if (!playing) return;
  const now = performance.now(), rate = Number($('rate').value) || 1;
  t = Math.min(duration, t + (now - lastTick) * rate); lastTick = now;
  $('scrub').value = String(Math.round(t)); render();
  if (t >= duration) { playing = false; $('play').textContent = 'Play'; return; }
  requestAnimationFrame(loop);
}
function render() {
  $('clock').textContent = Math.round(t) + ' ms';
  if (!decoded) return;
  $('cars').replaceChildren(...decoded.cars.map((car, i) => {
    const s = carStateAt(car, t), tr = document.createElement('tr');
    const cells = [car.info.name || ('car ' + i), num(s.speed, ' mm/s'), s.piece == null ? '—' : s.piece + '/' + s.location,
      mm(s.offset), s.direction === -1 ? 'rev' : s.direction === 1 ? 'fwd' : '—',
      (s.lastReceivedLaneId ?? '—') + '/' + (s.lastExecutedLaneId ?? '—'), s.laneRequests, s.cancels];
    cells.forEach(text => { const td = document.createElement('td'); td.textContent = text; tr.append(td); });
    if (s.cancels > 0 && s.lastCancelAt != null && t - s.lastCancelAt < 600) tr.className = 'row-off';
    return tr;
  }));
  const recent = timeline.filter(e => e.t <= t);
  const shown = recent.slice(-14);
  $('events').replaceChildren(...(shown.length ? shown.map(e => {
    const li = document.createElement('li');
    const who = e.car == null ? '' : ' · ' + e.label;
    const detail = e.kind === 'marker' ? ' · ' + (e.details?.text ?? e.markerKind ?? '') : '';
    li.textContent = `${Math.round(e.t)} ms · ${KIND[e.kind] || e.kind}${who}${detail}`;
    if (e.kind === 'cancelled' || e.kind === 'off-track') li.className = 'event-bad';
    if (recent.length && e === recent[recent.length - 1]) li.className = (li.className + ' event-now').trim();
    return li;
  }) : [Object.assign(document.createElement('li'), {className: 'note', textContent: 'No events yet.'})]));
}
