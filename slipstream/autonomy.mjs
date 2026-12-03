// Autonomous driving controller (R8.Autonomous) as a pure, deterministic state machine.
// Its guards ARE the safety invariants from review/AUTONOMY-DESIGN.md — the controller
// never emits a command a guard forbids. This is host logic only; it reconstructs no
// physics and proves nothing about the car. See autonomy.test.mjs (Level 1) and
// formal/Autonomy.tla (Level 2).
import {LANE_LIMIT} from './track.mjs';

export const AUTONOMY_DEFAULTS = Object.freeze({
  ceiling: 400, perCarCap: Infinity, curveTarget: 300, straightMargin: 150, laneMargin: 250
});

export const createAutonomy = () => ({phase: 'Idle', armed: false, lastLaneSection: null});
export const arm = state => ({...state, armed: true, phase: 'Armed', lastLaneSection: null});
export const disarm = state => ({...state, armed: false, phase: 'Idle', lastLaneSection: null});

const clampLane = v => Number.isFinite(v) ? Math.max(-LANE_LIMIT, Math.min(LANE_LIMIT, v)) : null;

// One control tick. obs describes the car's observed regions this tick:
//   connected, ready (bool); located, freshReference (bool); safety ('clear'|other);
//   offTrack (bool); ordinaryStraight (bool); remaining (mm); sectionVisit (any);
//   laneIntent (desired absolute lateral mm, or undefined for none).
// Returns {state, command:{speed, lane|null, pit}}. Guards enforce INV-1..7.
export function autonomyStep(state, obs = {}, config = {}) {
  const c = {...AUTONOMY_DEFAULTS, ...config};
  const cap = Math.max(0, Math.min(c.ceiling, Number.isFinite(c.perCarCap) ? c.perCarCap : c.ceiling));
  const curve = Math.max(0, Math.min(c.curveTarget, cap));

  // INV-2 / INV-3 / INV-7: any unsafe condition -> stop, open pit, disarm (no self-re-arm).
  const unsafe = !obs.connected || !obs.ready || obs.offTrack === true || (obs.safety !== undefined && obs.safety !== 'clear');
  if (unsafe) return {state: {...state, phase: 'Pit', armed: false, lastLaneSection: null}, command: {speed: 0, lane: null, pit: true}};

  if (!state.armed) return {state: {...state, phase: 'Idle'}, command: {speed: 0, lane: null, pit: false}};

  // Acquire: no lane or full speed until located with a fresh printed-code reference.
  if (!obs.located || !obs.freshReference) return {state: {...state, phase: 'Acquire'}, command: {speed: curve, lane: null, pit: false}};

  // Located + fresh + safe + armed.
  const onStraight = obs.ordinaryStraight === true && Number(obs.remaining) >= c.straightMargin;
  const speed = onStraight ? cap : curve;                       // INV-4 (<=cap) and INV-6 (curve<=curveTarget)
  let lane = null, lastLaneSection = state.lastLaneSection, phase = onStraight ? 'Cruise' : 'CurveSlow';

  // INV-1: a lane request needs a fresh reference, speed>0, safety clear (all true here),
  // an ordinary straight with margin, a desired lane, and one maneuver per section visit.
  const canLane = obs.ordinaryStraight === true && Number(obs.remaining) >= c.laneMargin && speed > 0;
  if (canLane && obs.laneIntent !== undefined && obs.sectionVisit !== state.lastLaneSection) {
    const target = clampLane(obs.laneIntent);
    if (target !== null) { lane = target; lastLaneSection = obs.sectionVisit; phase = 'LaneChange'; }
  }
  return {state: {...state, phase, lastLaneSection}, command: {speed, lane, pit: false}};
}

// The effective speed cap for a config, exposed for callers that clamp elsewhere too.
export const effectiveCap = (config = {}) => { const c = {...AUTONOMY_DEFAULTS, ...config}; return Math.max(0, Math.min(c.ceiling, Number.isFinite(c.perCarCap) ? c.perCarCap : c.ceiling)); };
