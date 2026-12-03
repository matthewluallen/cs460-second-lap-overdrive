// Server-side class telemetry board: an in-memory, TTL-bounded fan-in that scales to
// many cars across many classes (unlike a single relay room's 8-player cap). Each racer
// POSTs a compact report; the projector GETs the aggregated view. No broker, no MQTT —
// just small REST state over the existing HTTPS server. Pure logic; the server wires it.
import {mergeReport, projectorView, carReport, REPORT_TTL_MS} from './projector.mjs';

const CLASS_ID = /^[A-Za-z0-9_-]{1,32}$/;

export function createClassBoard({now = () => Date.now(), maxClasses = 32, maxCarsPerClass = 64, ttlMs = REPORT_TTL_MS} = {}) {
  const classes = new Map(); // classId -> {board:[reports], touched}
  const pruneClasses = t => { for (const [id, c] of classes) if (t - c.touched > ttlMs * 8) classes.delete(id); };

  function report(classId, raw) {
    if (!CLASS_ID.test(classId || '')) throw new Error('invalid classId');
    const rep = carReport(raw || {});
    if (rep.carId == null || String(rep.carId).length > 64) throw new Error('carId required');
    const t = now();
    let c = classes.get(classId);
    if (!c) { pruneClasses(t); if (classes.size >= maxClasses) throw new Error('too many classes'); c = {board: [], touched: t}; classes.set(classId, c); }
    c.board = mergeReport(c.board, rep, t).filter(r => t - (r.received ?? 0) <= ttlMs);
    if (c.board.length > maxCarsPerClass) c.board = c.board.sort((a, b) => (b.received ?? 0) - (a.received ?? 0)).slice(0, maxCarsPerClass);
    c.touched = t;
    return projectorView(c.board, t, {ttlMs});
  }

  function view(classId) {
    if (!CLASS_ID.test(classId || '')) throw new Error('invalid classId');
    const c = classes.get(classId), t = now();
    return projectorView(c ? c.board : [], t, {ttlMs});
  }

  return {report, view, classCount: () => classes.size};
}
