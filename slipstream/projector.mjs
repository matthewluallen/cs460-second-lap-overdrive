// Projector / spectator aggregation. Each racer laptop publishes a compact telemetry
// report (over the existing WebSocket relay — no broker, no MQTT/ZeroMQ); the projector
// merges the reports into a live board with a leaderboard and progress map. Pure (no
// DOM/network); app wires the relay and rendering.
import {buildLeaderboard} from './classroom.mjs';

export const REPORT_TTL_MS = 6000; // a car with no report for this long drops off the board

// Build the compact report a racer publishes. Keep it small (relay stateBytes ~3500).
export function carReport(car = {}) {
  const num = (v, d = null) => (Number.isFinite(v) ? v : d);
  return {
    carId: car.carId ?? null, label: car.label ?? null,
    model: car.model ?? null, modelName: car.modelName ?? null, firmware: car.firmware ?? null,
    speed: num(car.speed, 0), lane: num(car.lane), battery: num(car.battery),
    located: !!car.located, progress: num(car.progress), direction: num(car.direction),
    laps: num(car.laps, 0), bestLapMs: num(car.bestLapMs), lastLapMs: num(car.lastLapMs),
    offTrack: !!car.offTrack, wrongWay: !!car.wrongWay, color: typeof car.color === 'string' ? car.color : null,
    health: ['ok', 'stale', 'off-track', 'stopped'].includes(car.health) ? car.health : 'ok',
    activity: ['race', 'solo', 'testing', 'idle'].includes(car.activity) ? car.activity : 'testing',
    at: num(car.at, 0)
  };
}

// Merge a report into a board (Map or array of reports), newest wins per carId.
export function mergeReport(board = [], report, now = Date.now()) {
  const map = new Map((Array.isArray(board) ? board : []).map(r => [r.carId, r]));
  if (report && report.carId != null) map.set(report.carId, {...report, received: now});
  return [...map.values()];
}

// Drop stale cars and produce the projector view: live grid (sorted by progress then
// name) plus a best-lap leaderboard keyed by car (reusing the classroom ranking).
export function projectorView(board = [], now = Date.now(), {ttlMs = REPORT_TTL_MS} = {}) {
  const live = (Array.isArray(board) ? board : []).filter(r => r && r.carId != null && now - (r.received ?? r.at ?? 0) <= ttlMs);
  const grid = [...live].sort((a, b) =>
    (b.progress ?? -1) - (a.progress ?? -1) || String(a.label ?? a.modelName ?? '').localeCompare(String(b.label ?? b.modelName ?? '')));
  const leaderboard = buildLeaderboard(live.map(r => ({
    key: r.carId, label: r.label, modelName: r.modelName, firmware: r.firmware, bestLapMs: r.bestLapMs, laps: r.laps, at: r.at
  })));
  return {grid, leaderboard, count: live.length, at: now};
}
