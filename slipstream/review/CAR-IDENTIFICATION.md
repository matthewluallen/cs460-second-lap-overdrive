# Identifying which physical car you're connecting to

With many cars powered on, Chrome's native Bluetooth pairing dialog is useless
for identification: it shows each car's LOCAL_NAME, which the Anki SDK documents
as state + firmware version + a 13-byte *user-defined* name — mostly uninitialised
garbage that also mutates as the battery/charger state changes (hence the
`'% Drive` / `P\`0 Drive` entries). We cannot annotate or sort that dialog.

## What the OSINT turned up

- **Anki Drive SDK programming guide** (authoritative): every car broadcasts a
  manufacturer-data record `{ uint32 identifier; uint8 model_id; uint8 _reserved;
  uint16 product_id }`. So a **stable per-car unique id is advertised in the
  clear, without pairing** — we already receive it (we only used the model byte).
- **The stamped-on-bottom number is a separate scheme.** No source links it to the
  broadcast identifier, and Digital Dream Labs' own KB warns that for their
  hardware the serial *programmed into* the device can differ from the serial
  *printed on the bottom*. So "match the belly sticker to a chooser entry" is not
  reliable.
- **No public "set name" command.** The SDK only parses the user name; there is no
  documented C2V rename opcode, so we do not blind-write one to the cars.

## What we implemented

### 1. Parse + surface the broadcast identifier
`parseManufacturerData` (protocol.mjs) decodes the model, a provisional
little-endian u32 `identifier`, and always the **raw bytes**. The connect log and
the recorder now carry `Car ID <hex>`. The identifier offset is marked provisional
until confirmed on a real car — the raw dump lets us lock it.

### 0. LED blink-to-confirm (challenge-response) — the reliable primary path
After a student connects a real car, it **flashes its LED** (EFFECT.FLASH in its
assigned colour) and a prompt asks "Which car lit up? Yes / No — not my car."
**No** disconnects it so they can try the next entry; **Yes** keeps it and binds
the broadcast identifier to the student's name. This needs no flags and works on
every platform, so it is the default identification method in the student/kiosk
flow. (`identifyCar`/`identifyPrompt` in app.mjs; host tests cover both answers
via an injected `__identifyCar` seam.)

> **Field result:** on the classroom MacBook, the live RSSI scan below is a dead
> end — `requestLEScan` grants permission (Chrome's own preliminary scan even
> lists devices) but **no `advertisementreceived` events reach the page**, a known
> macOS in-page limitation (crbug.com/897312). The scanner now detects this (0
> signals after 7s) and points the user to blink-to-confirm. Keep the scanner for
> Android/ChromeOS machines where it works.

### 2. Live proximity scan (experimental) — works only where in-page scanning does
`scanCars` (ble.mjs) uses Chrome's `requestLeScan()` to stream advertisement
events *with RSSI* without connecting, and the "Find my car" overlay shows nearby
cars **sorted by signal strength**: hold your car against the laptop and it rises
to the top; tap it to connect. Needs
`chrome://flags/#enable-experimental-web-platform-features`; the button stays
hidden when unsupported.

Connecting to a scanned car: we try the scanned device directly, and if the
browser won't grant GATT to a scanned device we fall back to a native chooser
**filtered by that car's identifier** (`identifierFilter` builds a
manufacturer-data mask over bytes 2-5), so the dialog shows exactly one entry.

### 3. Identifier-keyed label registry
`slipstream.carLabel.<identifierHex>` maps a car's broadcast id to a saved name.
Unlike the per-origin `device.id`, the identifier is the same across browsers and
laptops, so a label (or a physical sticker we assign) travels with the car. On
connect a known car prefills its saved name.

## Still to confirm on hardware
- The exact identifier byte offset/endianness (read the raw dump off two cars).
- Whether a scanned device is directly connectable in this Chrome build, or the
  filtered-chooser fallback is always needed.
- Whether the RSSI separation is clean enough in a dense pile of cars (hold one
  right against the machine; the top entry should be unambiguous).
