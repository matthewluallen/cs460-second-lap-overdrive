// Projector / spectator page. Polls the shared class telemetry board and renders a
// live car grid, a best-lap leaderboard and a progress ring. Read-only; it never
// touches a car. The server aggregates (projectorView); this just draws the result.
import {api} from './net.mjs';

const $ = id => document.getElementById(id);
const CLASS_RE = /^[A-Za-z0-9_-]{1,32}$/;
const SVGNS = 'http://www.w3.org/2000/svg';
const params = new URLSearchParams(location.search);
$('code').value = params.get('class') || (() => { try { return localStorage.getItem('slipstream.classCode') || ''; } catch { return ''; } })();
$('code').oninput = () => { try { localStorage.setItem('slipstream.classCode', $('code').value.trim()); } catch {} tick(); };

const COLORS = ['#38bdf8', '#f59e0b', '#34d399', '#f472b6', '#a78bfa', '#f87171', '#facc15', '#22d3ee'];
const HEALTH = {ok: 'on track', stale: 'no signal', 'off-track': 'OFF TRACK', stopped: 'stopped', idle: 'idle'};
const mmps = v => Number.isFinite(v) ? Math.round(v) + ' mm/s' : '—';
const volts = v => Number.isFinite(v) ? (v / 1000).toFixed(2) + ' V' : '—';
const lane = v => Number.isFinite(v) ? v.toFixed(1) + ' mm' : '—';
const lap = ms => Number.isFinite(ms) ? (ms / 1000).toFixed(2) + ' s' : 'no lap yet';

function drawMap(grid) {
  const w = 760, h = 360, cx = w / 2, cy = h / 2, rx = w / 2 - 60, ry = h / 2 - 50;
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.setAttribute('class', 'map-svg');
  const track = document.createElementNS(SVGNS, 'ellipse');
  track.setAttribute('cx', cx); track.setAttribute('cy', cy); track.setAttribute('rx', rx); track.setAttribute('ry', ry);
  track.setAttribute('class', 'map-track'); svg.append(track);
  grid.forEach((car, i) => {
    const color = COLORS[i % COLORS.length];
    const located = car.located && Number.isFinite(car.progress);
    const angle = (located ? car.progress : 0) * 2 * Math.PI - Math.PI / 2;
    const x = cx + rx * Math.cos(angle), y = cy + ry * Math.sin(angle);
    const dot = document.createElementNS(SVGNS, 'circle');
    dot.setAttribute('cx', x); dot.setAttribute('cy', y); dot.setAttribute('r', 11);
    dot.setAttribute('fill', located ? color : '#555'); dot.setAttribute('class', 'map-car' + (car.health === 'off-track' ? ' map-off' : ''));
    svg.append(dot);
    const label = document.createElementNS(SVGNS, 'text');
    label.setAttribute('x', x); label.setAttribute('y', y - 16); label.setAttribute('text-anchor', 'middle');
    label.setAttribute('class', 'map-label'); label.textContent = car.label || car.modelName || 'car';
    svg.append(label);
  });
  const map = $('map'); map.replaceChildren(svg);
}

function render(view) {
  const grid = view.grid || [];
  $('grid').replaceChildren(...(grid.length ? grid.map((c, i) => {
    const tr = document.createElement('tr');
    const cells = [c.label || '—', c.modelName || ('model ' + (c.model ?? '?')), mmps(c.speed), lane(c.lane),
      Number.isFinite(c.laps) ? c.laps : 0, volts(c.battery), HEALTH[c.health] || c.health];
    cells.forEach((text, j) => { const td = document.createElement('td'); td.textContent = text; if (j === 0) td.style.color = COLORS[i % COLORS.length]; tr.append(td); });
    if (c.health === 'off-track') tr.className = 'row-off';
    return tr;
  }) : [rowMessage('No cars reporting yet.')]));
  $('board').replaceChildren(...((view.leaderboard || []).length
    ? view.leaderboard.map(r => { const li = document.createElement('li'); li.textContent = `${r.label || r.modelName || 'car'} · ${r.bestLapS.toFixed(2)} s${r.label && r.modelName ? ' (' + r.modelName + ')' : ''}`; return li; })
    : [liMessage('No laps recorded yet.')]));
  drawMap(grid);
}
function rowMessage(text) { const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = 7; td.textContent = text; td.className = 'note'; tr.append(td); return tr; }
function liMessage(text) { const li = document.createElement('li'); li.textContent = text; li.className = 'note'; return li; }

// Rolling session history so the board can be saved. Capped; one sample per poll, and
// only when something is reporting, to keep the file small.
const history = []; const HISTORY_MAX = 4000;
let lastView = null;
function recordHistory(view) {
  lastView = view;
  if (!view.count) return;
  history.push({at: view.at, cars: view.grid.map(c => ({carId: c.carId, label: c.label, modelName: c.modelName,
    speed: c.speed, lane: c.lane, laps: c.laps, bestLapMs: c.bestLapMs, progress: c.progress, health: c.health})) });
  if (history.length > HISTORY_MAX) history.splice(0, history.length - HISTORY_MAX);
}
$('saveBoard').onclick = () => {
  const code = $('code').value.trim() || 'class';
  const payload = {format: 'slipstream-class-session-v1', classCode: code, savedAt: new Date().toISOString(),
    finalLeaderboard: lastView?.leaderboard ?? [], cars: lastView?.grid ?? [], samples: history.length, history};
  const blob = new Blob([JSON.stringify(payload, null, 2)], {type: 'application/json'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = 'slipstream-board-' + code + '-' + Date.now() + '.json'; a.click(); URL.revokeObjectURL(a.href);
};

let inFlight = false;
async function tick() {
  const code = $('code').value.trim();
  if (!CLASS_RE.test(code)) { $('status').textContent = 'Enter a class code'; return; }
  if (inFlight) return; inFlight = true;
  try { const view = await api('/class/' + code); render(view); recordHistory(view); $('status').textContent = view.count + (view.count === 1 ? ' car' : ' cars') + ' · live · ' + history.length + ' saved samples'; }
  catch { $('status').textContent = 'Waiting for the server…'; }
  finally { inFlight = false; }
}
setInterval(tick, 1500); tick();
