// The car badge must render for ANY car type: every model, an unidentified car, and
// an unknown model number — never throwing, always a valid shape + name.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {carBadge, CAR_GLYPH, TRUCK_GLYPH} from './carbadge.mjs';
const vehicles = JSON.parse(readFileSync(new URL('./data/vehicles.json', import.meta.url)));

test('every model in vehicles.json produces a valid badge', () => {
  for (const id of Object.keys(vehicles.models)) {
    const b = carBadge(Number(id), {vehicles});
    assert.ok(b.modelName && typeof b.modelName === 'string', id + ' has a name');
    assert.ok(b.shape === 'car' || b.shape === 'truck', id + ' has a shape');
    assert.ok(b.path === CAR_GLYPH || b.path === TRUCK_GLYPH, id + ' has a glyph');
    assert.equal(b.known, true);
  }
});

test('an unidentified car (model 0 / null / undefined) gets a generic badge', () => {
  for (const m of [0, null, undefined]) {
    const b = carBadge(m, {vehicles});
    assert.equal(b.modelName, 'Unidentified car');
    assert.equal(b.known, false);
    assert.equal(b.shape, 'car');
  }
});

test('an unknown model number does not throw and reads as Unknown', () => {
  const b = carBadge(9999, {vehicles});
  assert.equal(b.modelName, 'Unknown model');
  assert.equal(b.known, false);
  assert.ok(b.path);
});

test('truck models get the truck shape, cars get the car shape', () => {
  const truckId = Object.keys(vehicles.models).find(id => vehicles.models[id].truck);
  const carId = Object.keys(vehicles.models).find(id => !vehicles.models[id].truck);
  if (truckId) assert.equal(carBadge(Number(truckId), {vehicles}).shape, 'truck');
  assert.equal(carBadge(Number(carId), {vehicles}).shape, 'car');
});

test('the driver name is the label when given; colour passes through; no vehicles still works', () => {
  assert.equal(carBadge(12, {name: ' Alex ', vehicles}).label, 'Alex');
  assert.equal(carBadge(12, {vehicles}).label, vehicles.models['12'].name);
  assert.equal(carBadge(12, {color: '#ff8800', vehicles}).color, '#ff8800');
  const noVeh = carBadge(12, {});
  assert.equal(noVeh.modelName, 'Unknown model');
  assert.ok(noVeh.shape === 'car');
});
