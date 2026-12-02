// Power Zone capture & mapping tooling (Sprint D1). Turns captured special-code
// observations (Car telemetry.zoneObservations) into a code -> location inference,
// so a real drive across the F&F Power Zone can be analysed afterwards. This awards
// NO game effect and proves no physical zone entry; the native engine gates the
// real effect on localization, piece type, direction, cooldown and targeting
// (see review/POWER-ZONE-AUDIT.md). Implementing effects is Sprint D2 and needs this
// mapping plus committed hardware evidence first.

// Supercodes the decompiled Localization::ProcessZoneFxUpdate accepts for the zone.
export const KNOWN_ZONE_CODES = Object.freeze([0x75f9, 0x27db]);

const hex = n => '0x' + (n >>> 0).toString(16);
const mode = arr => { const c = new Map(); let best = null, n = -1; for (const v of arr) { const k = (c.get(v) ?? 0) + 1; c.set(v, k); if (k > n) { n = k; best = v; } } return best; };

// observations: array of {type, code, rawTag, at, located, pieceIndex, pieceId,
// progress, direction, lateral, speed}. minSamples: located samples on a single
// consistent piece+direction needed before a code's location is called "consistent".
export function mapZoneObservations(observations = [], {minSamples = 3} = {}) {
  const all = Array.isArray(observations) ? observations : [];
  const byCode = new Map();
  for (const o of all) { if (!byCode.has(o.code)) byCode.set(o.code, []); byCode.get(o.code).push(o); }

  const codes = [...byCode.entries()].map(([code, samples]) => {
    const located = samples.filter(s => s.located);
    const pieceIndex = located.length ? mode(located.map(s => s.pieceIndex)) : null;
    const onPiece = located.filter(s => s.pieceIndex === pieceIndex);
    const pieceId = onPiece.length ? mode(onPiece.map(s => s.pieceId)) : null;
    const directions = [...new Set(onPiece.map(s => s.direction).filter(d => d !== null && d !== undefined))];
    const progresses = onPiece.map(s => s.progress).filter(Number.isFinite);
    const progress = progresses.length ? {
      min: Math.min(...progresses), max: Math.max(...progresses),
      mean: progresses.reduce((a, b) => a + b, 0) / progresses.length
    } : null;
    const consistent = onPiece.length >= minSamples && directions.length === 1 && located.every(s => s.pieceIndex === pieceIndex);
    let confidence = 'none';
    if (located.length === 0) confidence = 'none';
    else if (!consistent) confidence = 'low';
    else confidence = 'location-consistent';
    return {
      code, hex: hex(code), known: KNOWN_ZONE_CODES.includes(code),
      samples: samples.length, located: located.length,
      pieceIndex: consistent ? pieceIndex : (located.length ? pieceIndex : null),
      pieceId: consistent ? pieceId : (located.length ? pieceId : null),
      directions, progress, consistent, confidence,
      note: confidence === 'location-consistent'
        ? 'Consistent location across samples. This is an inferred location, not proof of a game effect; the native engine applies more gates.'
        : confidence === 'low'
          ? 'Located samples disagree on piece/direction or are too few; capture more clean passes.'
          : 'No localized samples for this code; drive the zone with good telemetry and recapture.'
    };
  }).sort((a, b) => b.located - a.located);

  return {
    codes,
    totalObservations: all.length,
    unlocated: all.filter(o => !o.located).length,
    knownCodesSeen: codes.filter(c => c.known).map(c => c.hex),
    ready: codes.some(c => c.known && c.consistent),
    note: 'Capture-and-map only. No Power Zone effect is implemented or awarded (Sprint D2, gated on this mapping plus hardware evidence).'
  };
}
