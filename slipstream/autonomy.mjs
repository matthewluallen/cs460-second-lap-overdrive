// Autonomous driving controller (R8.Autonomous) as a pure, deterministic state machine.
// Its guards ARE the safety invariants from review/AUTONOMY-DESIGN.md — the controller
// never emits a command a guard forbids. This is host logic only; it reconstructs no
// physics and proves nothing about the car. See autonomy.test.mjs (Level 1) and
// formal/Autonomy.tla (Level 2).
import {LANE_LIMIT} from './track.mjs';

export const AUTONOMY_DEFAULTS = Object.freeze({
  ceiling: 400, perCarCap: Infinity, cruise: Infinity, curveTarget: 300, straightMargin: 150, laneMargin: 250
});

// Self-driving difficulty levels, calm -> crazy. Each scales the straight cruise
// speed, the curve target, the margins the planner needs before it commits, and
// the weave (how many lanes wide it sweeps, and how often). Speeds are TARGETS:
// the real cap is always min(operator topSpeed, per-car cap, cruise), and curve
// speed is min(curveTarget, cap), so a level can never exceed the operator's
// global ceiling. laneSpanLanes/laneEverySections drive the game's lane planner;
// 0 lanes = stay centred. curveTarget rises gently (curves derail), cruise rises
// hard (straights are safe).
export const AUTONOMY_LEVELS = Object.freeze({
  calm:     Object.freeze({label: 'Calm',     cruise: 260, curveTarget: 200, straightMargin: 260, laneMargin: 420, laneSpanLanes: 0, laneEverySections: 0}),
  cruise:   Object.freeze({label: 'Cruise',   cruise: 360, curveTarget: 260, straightMargin: 200, laneMargin: 320, laneSpanLanes: 1, laneEverySections: 3}),
  spirited: Object.freeze({label: 'Spirited', cruise: 450, curveTarget: 300, straightMargin: 150, laneMargin: 250, laneSpanLanes: 2, laneEverySections: 2}),
  race:     Object.freeze({label: 'Race',     cruise: 600, curveTarget: 340, straightMargin: 120, laneMargin: 210, laneSpanLanes: 2, laneEverySections: 1}),
  crazy:    Object.freeze({label: 'Crazy',    cruise: 760, curveTarget: 380, straightMargin: 90,  laneMargin: 170, laneSpanLanes: 3, laneEverySections: 1}),
});
export const AUTONOMY_LEVEL_ORDER = Object.freeze(['calm', 'cruise', 'spirited', 'race', 'crazy']);
export const DEFAULT_AUTONOMY_LEVEL = 'spirited';
// The autonomyStep config half of a level (speed/margins). Lane weave fields stay
// with the caller, which builds laneIntent. Unknown names fall back to the default.
export const levelConfig = name => {
  const l = AUTONOMY_LEVELS[name] || AUTONOMY_LEVELS[DEFAULT_AUTONOMY_LEVEL];
  return {cruise: l.cruise, curveTarget: l.curveTarget, straightMargin: l.straightMargin, laneMargin: l.laneMargin};
};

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
  // INV-4: the cap is the lowest of the operator ceiling, the per-car cap, and the
  // level's cruise target — a level raises the target but never the hard ceiling.
  const cap = Math.max(0, Math.min(c.ceiling,
    Number.isFinite(c.perCarCap) ? c.perCarCap : c.ceiling,
    Number.isFinite(c.cruise) ? c.cruise : c.ceiling));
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
export const effectiveCap = (config = {}) => { const c = {...AUTONOMY_DEFAULTS, ...config}; return Math.max(0, Math.min(c.ceiling, Number.isFinite(c.perCarCap) ? c.perCarCap : c.ceiling, Number.isFinite(c.cruise) ? c.cruise : c.ceiling)); };
