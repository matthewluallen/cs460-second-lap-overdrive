// Web Bluetooth transport. The page that calls this owns the radio; no server is involved.
import {UUIDS, MANUFACTURER_KEY, modelFromManufacturerData, parseManufacturerData} from './protocol.mjs';

export const bluetoothAvailable = () => typeof navigator !== 'undefined' && !!navigator.bluetooth;

export class BleLink {
  constructor(device) { this.device = device; this.listeners = new Set(); this.closed = new Set(); this.model = null; this.identifier = null; this.identifierHex = null; this.advRaw = null; this.early = []; this.earlyDropped = 0; this.earlyDelivered = 0; this.active = true; this.notificationsReady = false; }
  get name() { return (this.device.name || '').replace(/[^\x20-\x7e]/g, '').trim(); }
  get id() { return this.device.id; }
  onNotify(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  drainNotifications() {
    if (!this.active || !this.listeners.size) return;
    if (this.earlyDropped) throw new Error('Startup notification overflow; reconnect before driving');
    this.notificationsReady = true;
    this.earlyDelivered += this.early.length;
    for (const bytes of this.early.splice(0)) for (const fn of this.listeners) fn(bytes);
  }
  onClose(fn) { this.closed.add(fn); }
  // Best effort: the model id is only in the advertisement, which stops on connect.
  async #sniffModel() {
    const device = this.device;
    if (typeof device.watchAdvertisements !== 'function') return;
    const stop = new AbortController();
    try {
      await new Promise(async resolve => {
        const timer = setTimeout(resolve, 1500);
        device.addEventListener('advertisementreceived', event => {
          const data = event.manufacturerData?.get(MANUFACTURER_KEY);
          const parsed = parseManufacturerData(data);
          // Capture the raw bytes and provisional identifier even if the model byte
          // is absent, so a physical car's identifier can be read and verified.
          if (parsed) { this.advRaw = parsed.raw; if (parsed.identifier !== null) { this.identifier = parsed.identifier; this.identifierHex = parsed.identifierHex; } }
          const model = modelFromManufacturerData(data);
          if (model) { this.model = model; clearTimeout(timer); resolve(); }
        });
        try { await device.watchAdvertisements({signal: stop.signal}); } catch { clearTimeout(timer); resolve(); }
      });
    } finally { stop.abort(); }
  }
  async open() {
    await this.#sniffModel();
    this.gone = () => { this.active=false; this.early=[]; for (const fn of this.closed) fn(); };
    this.device.addEventListener('gattserverdisconnected', this.gone);
    const gatt = await this.device.gatt.connect();
    const service = await gatt.getPrimaryService(UUIDS.service);
    this.rx = await service.getCharacteristic(UUIDS.notify);
    this.tx = await service.getCharacteristic(UUIDS.write);
    this.rx.addEventListener('characteristicvaluechanged', event => {
      const v = event.target.value, bytes = new Uint8Array(v.buffer, v.byteOffset, v.byteLength).slice();
      if (!this.active) return;
      if (!this.notificationsReady) {
        if (this.early.length < 64 && bytes.length <= 512) this.early.push(bytes);
        else this.earlyDropped++;
        return;
      }
      for (const fn of this.listeners) fn(bytes);
    });
    await this.rx.startNotifications();
    this.fast = !!this.tx.properties.writeWithoutResponse;
  }
  async write(bytes) {
    if (!this.device.gatt?.connected) throw new Error('Car disconnected');
    if (this.fast) await this.tx.writeValueWithoutResponse(bytes); else await this.tx.writeValueWithResponse(bytes);
  }
  close() { this.active=false; this.early=[]; this.listeners.clear(); try { this.device.removeEventListener('gattserverdisconnected', this.gone); this.device.gatt?.disconnect(); } catch {} }
}

export async function chooseCar(showAll = false) {
  if (!bluetoothAvailable()) throw new Error('Web Bluetooth is not available. Use desktop Chrome or Edge over HTTPS or localhost.');
  const options = showAll
    ? {acceptAllDevices: true, optionalServices: [UUIDS.service], optionalManufacturerData: [MANUFACTURER_KEY]}
    : {filters: [{services: [UUIDS.service]}], optionalManufacturerData: [MANUFACTURER_KEY]};
  return new BleLink(await navigator.bluetooth.requestDevice(options));
}

// --- Live proximity scan (experimental) ------------------------------------
// Chrome exposes requestLEScan() only behind
// chrome://flags/#enable-experimental-web-platform-features. It streams
// advertisement events (with RSSI) for nearby devices WITHOUT connecting, so we
// can show a live list where the car held against the laptop — the strongest
// signal — rises to the top.
export const leScanSupported = () => bluetoothAvailable() && typeof navigator.bluetooth.requestLEScan === 'function';
export const rankByRssi = entries => [...entries].sort((a, b) => (b.rssi ?? -999) - (a.rssi ?? -999));

export async function scanCars(onUpdate) {
  if (!leScanSupported()) throw new Error('Live scanning needs Chrome or Edge with chrome://flags/#enable-experimental-web-platform-features enabled, then a restart.');
  const seen = new Map();
  let raw = 0, other = 0;                       // raw = all adverts; other = non-Anki
  const handler = event => {
    raw++;
    const data = event.manufacturerData?.get(MANUFACTURER_KEY);
    const uuids = event.uuids || [];
    const isAnki = !!data || uuids.includes(UUIDS.service);
    if (isAnki) {
      const parsed = parseManufacturerData(data), prev = seen.get(event.device.id) || {};
      seen.set(event.device.id, {
        device: event.device, id: event.device.id,
        name: (event.device.name || '').replace(/[^\x20-\x7e]/g, '').trim() || prev.name || '',
        model: parsed?.model ?? prev.model ?? null,
        identifier: parsed?.identifier ?? prev.identifier ?? null,
        identifierHex: parsed?.identifierHex ?? prev.identifierHex ?? null,
        raw: parsed?.raw ?? prev.raw ?? null,
        rssi: typeof event.rssi === 'number' ? event.rssi : (prev.rssi ?? null),
        at: Date.now()
      });
    } else { other++; }
    // Report the car list plus a diagnostic count so a quiet scan is visible.
    onUpdate(rankByRssi([...seen.values()]), {raw, other, cars: seen.size});
  };
  navigator.bluetooth.addEventListener('advertisementreceived', handler);
  let scan;
  try { scan = await navigator.bluetooth.requestLEScan({acceptAllAdvertisements: true, keepRepeatedDevices: true}); }
  catch (error) { navigator.bluetooth.removeEventListener('advertisementreceived', handler); throw error; }
  return {stop() { try { scan.stop(); } catch {} navigator.bluetooth.removeEventListener('advertisementreceived', handler); }};
}

// requestDevice filter that matches exactly one car by its broadcast identifier,
// so the native chooser shows a single entry. Bytes 2..5 are the u32 identifier
// (little-endian) in the manufacturer-data record; bytes 0..1 are masked out.
export function identifierFilter(identifier) {
  const prefix = new Uint8Array(6), mask = new Uint8Array([0, 0, 0xff, 0xff, 0xff, 0xff]);
  new DataView(prefix.buffer).setUint32(2, identifier >>> 0, true);
  return {manufacturerData: [{companyIdentifier: MANUFACTURER_KEY, dataPrefix: prefix, mask}]};
}

// Connect to a car chosen from the scan. A device discovered via requestLEScan
// often cannot be connected to directly (no granted GATT permission), so if the
// direct link fails we fall back to a chooser filtered to just this car.
export async function linkForScan(entry) {
  return new BleLink(entry.device);
}
export async function chooseCarByIdentifier(identifier) {
  if (!bluetoothAvailable()) throw new Error('Web Bluetooth is not available.');
  if (!Number.isFinite(identifier)) return chooseCar(true);
  return new BleLink(await navigator.bluetooth.requestDevice(
    {filters: [identifierFilter(identifier)], optionalServices: [UUIDS.service], optionalManufacturerData: [MANUFACTURER_KEY]}));
}
