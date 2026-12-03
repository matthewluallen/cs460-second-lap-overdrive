// Per-car capability registry. For a given car model and firmware it reports which
// controls and speeds have been PHYSICALLY ACCEPTED (with committed evidence), which
// are software-ready but not yet hardware-accepted, and which skills/tools and attacks
// are catalogued. It never raises a status beyond the committed hardware evidence —
// an ACK or a passing software test is not physical acceptance.
import {WEAPON_LABEL} from './battle.mjs';

// Hardware-accepted capability, keyed by `${model}:${firmware}`. Only add an entry
// backed by evidence committed under review/. See RELATIVE-LANE-CONTROLS.md.
export const ACCEPTED = Object.freeze({
  // Model 12 = Guardian, firmware 11866.
  '12:11866': Object.freeze({
    scan: true, forwardLaps: true, computerSteering: true, acceptedCeiling: 300,
    evidence: 'review/RELATIVE-LANE-CONTROLS.md',
    note: 'SDK scan, three forward laps, isolated left/right shifts and a Computer round, all at 300 mm/s.'
  })
});

export const CURVE_TARGET = 300;                       // demonstrated curve speed, mm/s
export const MAX_CONFIGURABLE = Object.freeze({student: 300, advanced: 1200});

const mark = (state, note) => ({state, note});

// state values: 'accepted' (hardware evidence), 'software' (coded + tested, not on a
// car), 'unverified' (no accepted evidence for this model/firmware), 'unimplemented'.
export function carCapabilities({model, name, version, vehicles, weapons, view = 'advanced'} = {}) {
  const key = `${model}:${version}`;
  const accepted = ACCEPTED[key] ?? null;
  const spec = vehicles?.models?.[String(model)] ?? null;
  const identity = {model: model ?? null, name: name ?? spec?.name ?? 'Unknown', firmware: version ?? null, accepted: !!accepted};

  const controls = {
    computer: accepted?.computerSteering
      ? mark('accepted', accepted.evidence)
      : mark('unverified', 'No accepted Computer steering for this model/firmware'),
    browser: mark('software', 'Reference-gated discrete nudges; not hardware-accepted'),
    phone:   mark('software', 'Grid-snapped tilt steering; not hardware-accepted — see review/PHONE-STEERING.md'),
    gamepad: mark('software', 'Grid-snapped stick steering; not hardware-accepted')
  };

  const speed = {
    acceptedCeiling: accepted?.acceptedCeiling ?? null,
    curveTarget: CURVE_TARGET,
    maxConfigurable: MAX_CONFIGURABLE[view] ?? MAX_CONFIGURABLE.advanced,
    note: accepted
      ? `Accepted at ${accepted.acceptedCeiling} mm/s; higher ceilings are software-only until trialed. Curve assist caps curves to ${CURVE_TARGET} mm/s.`
      : `No accepted speed for this model/firmware; start at ${CURVE_TARGET} mm/s under supervision.`
  };

  const tools = [
    {id: 'curve-assist', name: 'Curve assist', status: 'software', note: 'Auto-slow on curves to allow a higher straight ceiling (opt-in).'},
    {id: 'lane-nudge', name: 'Lane nudge', status: accepted?.computerSteering ? 'accepted' : 'software', note: 'Discrete left/right lane steps from the measured position.'}
  ];

  const attacks = spec ? Object.entries(spec.bays ?? {}).flatMap(([bay, items]) =>
    (items ?? []).map(item => ({
      bay, item,
      name: WEAPON_LABEL[weapons?.[item]?.type] ?? item,
      status: 'unimplemented',
      note: 'Catalogued from the original app; attacks are not implemented or hardware-accepted. Power Zone capture is the prerequisite (review/POWER-ZONE-AUDIT.md).'
    }))) : [];

  return {identity, controls, speed, tools, attacks};
}
