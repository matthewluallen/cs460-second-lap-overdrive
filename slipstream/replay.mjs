// Trace replay core. Turns a saved Slipstream trace into per-car decoded timelines and
// a reconstructed state at any time, reusing the real protocol decoder. Pure (no DOM);
// the viewer page renders it. This reads what was recorded; it does not re-run control
// logic, so reconstructed state is the car's reported telemetry, not a fresh simulation.
import {decode, ID} from './protocol.mjs';
import {validate} from './trace.mjs';

const fromHex = s => Uint8Array.from((String(s).match(/[0-9a-fA-F]{2}/g) || []).map(b => parseInt(b, 16)));

export function decodeTrace(trace) {
  validate(trace);
  const cars = trace.cars.map(info => ({info, events: []}));
  for (const [t, ci, dir, h] of trace.events) {
    const bytes = fromHex(h);
    let messages = [];
    try { messages = decode(bytes); } catch {}
    cars[ci]?.events.push({t, dir, op: bytes[1], messages});
  }
  const last = trace.events.length ? trace.events[trace.events.length - 1][0] : 0;
  return {cars, markers: (trace.markers || []).slice(), duration: last, source: trace.source ?? 'unknown', recorded: trace.recorded ?? null};
}

// Reconstruct one decoded car's reported state at time t (ms). TX command opcodes are
// read raw (the decoder names RX messages, not outgoing commands); RX telemetry is
// taken from decoded messages.
export function carStateAt(car, t) {
  const s = {t, speed: null, piece: null, location: null, offset: null, direction: null,
    onTrack: null, battery: null, lastReceivedLaneId: null, lastExecutedLaneId: null,
    lastLaneRequestAt: null, lastOffsetSetAt: null, lastSpeedCmdAt: null, lastCancelAt: null,
    laneRequests: 0, offsetSets: 0, cancels: 0, positions: 0, lastEventAt: null};
  for (const ev of car.events) {
    if (ev.t > t) break;
    s.lastEventAt = ev.t;
    if (ev.dir === 'tx') {
      if (ev.op === ID.CHANGE_LANE) { s.lastLaneRequestAt = ev.t; s.laneRequests++; }
      else if (ev.op === ID.SET_OFFSET) { s.lastOffsetSetAt = ev.t; s.offsetSets++; }
      else if (ev.op === ID.SET_SPEED) s.lastSpeedCmdAt = ev.t;
    } else {
      for (const m of ev.messages) {
        if (m.type === 'position') {
          s.piece = m.pieceId; s.location = m.locationId; s.positions++;
          if (Number.isFinite(m.offset)) s.offset = m.offset;
          if (Number.isFinite(m.speed)) s.speed = m.speed;
          if ('reverse' in m) s.direction = m.reverse ? -1 : 1;
          if (m.lastReceivedLaneChangeId != null) s.lastReceivedLaneId = m.lastReceivedLaneChangeId;
          if (m.lastExecutedLaneChangeId != null) s.lastExecutedLaneId = m.lastExecutedLaneChangeId;
        } else if (m.type === 'speed') { if (Number.isFinite(m.actual)) s.speed = m.actual; }
        else if (m.type === 'laneChange') { if (m.cancelled) { s.lastCancelAt = ev.t; s.cancels++; } if (Number.isFinite(m.currentOffset)) s.offset = m.currentOffset; }
        else if (m.type === 'offset') { if (Number.isFinite(m.offset)) s.offset = m.offset; }
        else if (m.type === 'status') s.onTrack = m.onTrack;
        else if (m.type === 'battery') s.battery = m.millivolts;
      }
    }
  }
  return s;
}

// Notable events across all cars, for a scrubbable timeline: lane requests, cancellations,
// offset resets, off-track, plus recorded markers. Sorted by time.
export function replayTimeline(decoded) {
  const out = [];
  decoded.cars.forEach((car, ci) => {
    const label = car.info.name || ('car ' + ci);
    for (const ev of car.events) {
      if (ev.dir === 'tx' && ev.op === ID.CHANGE_LANE) out.push({t: ev.t, car: ci, label, kind: 'lane-request'});
      else if (ev.dir === 'tx' && ev.op === ID.SET_OFFSET) out.push({t: ev.t, car: ci, label, kind: 'offset-set'});
      for (const m of ev.messages) {
        if (m.type === 'laneChange' && m.cancelled) out.push({t: ev.t, car: ci, label, kind: 'cancelled'});
        else if (m.type === 'delocalized') out.push({t: ev.t, car: ci, label, kind: 'off-track'});
        else if (m.type === 'collision') out.push({t: ev.t, car: ci, label, kind: 'collision'});
      }
    }
  });
  for (const mk of decoded.markers) out.push({t: mk.timeMs, car: null, label: 'log', kind: 'marker', details: mk.details, markerKind: mk.kind});
  return out.sort((a, b) => a.t - b.t);
}
