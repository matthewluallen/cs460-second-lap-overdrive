// Trace replay viewer. Loads a saved Slipstream trace, lets you scrub/play, and shows
// each car's reconstructed telemetry and a timeline of lane requests, cancellations,
// off-track events and markers. Read-only; reuses the real decoder via replay.mjs.
import {decodeTrace, carStateAt, replayTimeline} from './replay.mjs';

const $ = id => document.getElementById(id);
const SVGNS = 'http://www.w3.org/2000/svg';
const COLORS = ['#38bdf8', '#f59e0b', '#34d399', '#f472b6', '#a78bfa', '#f87171', '#facc15', '#22d3ee'];
let decoded = null, timeline = [], duration = 0, t = 0, playing = false, lastTick = 0;
let mode = 'trace', session = null; // session: {start, samples:[{rel,cars}]}

const num = (v, suffix = '') => Number.isFinite(v) ? v + suffix : '—';
const mm = v => Number.isFinite(v) ? v.toFixed(1) + ' mm' : '—';
const KIND = {'lane-request': 'lane request', 'offset-set': 'offset set', cancelled: 'CANCELLED', 'off-track': 'OFF TRACK', collision: 'collision', marker: 'log'};

$('file').onchange = async e => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (data && data.format === 'slipstream-class-session-v1') loadSession(data);
    else loadTrace(data);
    t = 0; $('scrub').value = '0'; $('scrub').disabled = false; $('play').disabled = false; $('status').textContent = '';
    render();
  } catch (err) { $('status').textContent = 'Could not read file: ' + (err?.message || err); decoded = null; session = null; $('play').disabled = true; $('scrub').disabled = true; }
};
function loadTrace(data) {
  mode = 'trace'; session = null; $('raceMap').hidden = true;
  decoded = decodeTrace(data); timeline = replayTimeline(decoded); duration = decoded.duration;
  $('scrub').max = String(duration);
  $('meta').textContent = `${decoded.source} · recorded ${decoded.recorded || 'unknown'} · ${decoded.cars.length} car(s) · ${Math.round(duration)} ms · ${timeline.length} events`;
}
function loadSession(data) {
  mode = 'session'; decoded = null; $('raceMap').hidden = false;
  const hist = Array.isArray(data.history) ? data.history.filter(h => Number.isFinite(h.at)).sort((a, b) => a.at - b.at) : [];
  const start = hist.length ? hist[0].at : 0;
  session = {start, samples: hist.map(h => ({rel: h.at - start, cars: h.cars || []}))};
  duration = session.samples.length ? session.samples[session.samples.length - 1].rel : 0;
  $('scrub').max = String(duration);
  $('meta').textContent = `Race · class ${data.classCode || '?'} · saved ${data.savedAt || '?'} · ${session.samples.length} samples · ${Math.round(duration / 1000)} s`;
}
const colorFor = (c, i) => c.color || COLORS[i % COLORS.length];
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
  $('clock').textContent = (mode === 'session' ? (t / 1000).toFixed(1) + ' s' : Math.round(t) + ' ms');
  if (mode === 'session') return renderSession();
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
function rowMessage(text) { const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = 8; td.textContent = text; td.className = 'note'; tr.append(td); return tr; }
function renderSession() {
  if (!session || !session.samples.length) return;
  let s = session.samples[0];
  for (const sample of session.samples) { if (sample.rel <= t) s = sample; else break; }
  const cars = [...s.cars].sort((a, b) => (b.laps ?? 0) - (a.laps ?? 0) || (b.progress ?? -1) - (a.progress ?? -1));
  $('cars').replaceChildren(...(cars.length ? cars.map((c, i) => {
    const tr = document.createElement('tr'), off = c.offTrack || c.health === 'off-track';
    const cells = ['#' + (i + 1) + ' ' + (c.label || c.modelName || 'car'), Number.isFinite(c.speed) ? Math.round(c.speed) + ' mm/s' : '—',
      c.progress == null ? '—' : Math.round(((c.progress % 1 + 1) % 1) * 100) + '%', mm(c.lane), '—', '—',
      (c.laps ?? 0) + ' laps', off ? 'OFF' : c.wrongWay ? '⟲ wrong way' : 'on track'];
    cells.forEach((text, j) => { const td = document.createElement('td'); td.textContent = text; if (j === 0) td.style.color = colorFor(c, i); tr.append(td); });
    if (off) tr.className = 'row-off';
    return tr;
  }) : [rowMessage('No cars in this sample.')]));
  $('events').replaceChildren();
  drawRaceRing(s.cars);
}
function drawRaceRing(cars) {
  const w = 760, h = 320, cx = w / 2, cy = h / 2, rx = w / 2 - 60, ry = h / 2 - 44;
  const svg = document.createElementNS(SVGNS, 'svg'); svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.setAttribute('class', 'map-svg');
  const track = document.createElementNS(SVGNS, 'ellipse');
  track.setAttribute('cx', cx); track.setAttribute('cy', cy); track.setAttribute('rx', rx); track.setAttribute('ry', ry); track.setAttribute('class', 'map-track');
  svg.append(track);
  cars.forEach((c, i) => {
    const off = c.offTrack || c.health === 'off-track', located = Number.isFinite(c.progress) && !off;
    const a = (located ? c.progress : 0) * 2 * Math.PI - Math.PI / 2;
    const x = cx + rx * Math.cos(a), y = cy + ry * Math.sin(a);
    const dot = document.createElementNS(SVGNS, 'circle'); dot.setAttribute('cx', x); dot.setAttribute('cy', y); dot.setAttribute('r', 11);
    dot.setAttribute('fill', off ? '#555' : colorFor(c, i)); dot.setAttribute('class', 'map-car' + (off ? ' map-off' : ''));
    svg.append(dot);
    const label = document.createElementNS(SVGNS, 'text'); label.setAttribute('x', x); label.setAttribute('y', y - 16);
    label.setAttribute('text-anchor', 'middle'); label.setAttribute('class', 'map-label'); label.setAttribute('fill', off ? '#94a3b8' : colorFor(c, i));
    label.textContent = (c.label || c.modelName || 'car') + (c.wrongWay ? ' ⟲' : '');
    svg.append(label);
  });
  $('map').replaceChildren(svg);
}
