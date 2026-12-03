import test from 'node:test';
import assert from 'node:assert/strict';
import {parseManufacturerData, modelFromManufacturerData} from './protocol.mjs';
import {rankByRssi, identifierFilter} from './ble.mjs';

const view = bytes => new DataView(Uint8Array.from(bytes).buffer);

test('parseManufacturerData reads model (byte 1) and a little-endian u32 identifier (bytes 2-5)', () => {
  // reserved, model=12, identifier=0x11223344 LE -> 44 33 22 11
  const v = view([0x00, 12, 0x44, 0x33, 0x22, 0x11, 0xBE, 0xEF]);
  const p = parseManufacturerData(v);
  assert.equal(p.model, 12);
  assert.equal(p.identifier, 0x11223344);
  assert.equal(p.identifierHex, '11223344');
  assert.equal(p.raw, '00 0c 44 33 22 11 be ef');
  assert.equal(modelFromManufacturerData(v), 12, 'back-compat model accessor unchanged');
});

test('parseManufacturerData tolerates short records (model only, no identifier)', () => {
  const p = parseManufacturerData(view([0x00, 7]));
  assert.equal(p.model, 7);
  assert.equal(p.identifier, null);
  assert.equal(p.identifierHex, null);
});

test('parseManufacturerData returns null for empty/absent data', () => {
  assert.equal(parseManufacturerData(null), null);
  assert.equal(parseManufacturerData(view([0x00])), null);
});

test('rankByRssi sorts strongest (closest) first; missing rssi sinks to the bottom', () => {
  const ranked = rankByRssi([
    {id: 'a', rssi: -80}, {id: 'b', rssi: -40}, {id: 'c', rssi: null}, {id: 'd', rssi: -55}]);
  assert.deepEqual(ranked.map(e => e.id), ['b', 'd', 'a', 'c']);
});

test('identifierFilter builds a manufacturer-data mask matching only bytes 2-5', () => {
  const f = identifierFilter(0x11223344);
  assert.equal(f.manufacturerData[0].companyIdentifier, 0xefbe);
  assert.deepEqual([...f.manufacturerData[0].mask], [0, 0, 0xff, 0xff, 0xff, 0xff]);
  assert.deepEqual([...f.manufacturerData[0].dataPrefix], [0, 0, 0x44, 0x33, 0x22, 0x11]);
});
