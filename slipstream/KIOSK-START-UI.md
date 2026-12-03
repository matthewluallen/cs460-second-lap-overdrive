# A6 — Kiosk start UI

A simple, stepped lobby that gets any student from "nothing" to "connected and
ready to drive" in a few large, obvious taps — while working for **any car
type**, not just the big trucks.

## Why

The normal class page is dense: connection-settings, model pickers, control
toggles, advanced panels. That's right for development but intimidating for a
first-time driver on the floor. A6 wraps the confusing part (identity + connect)
in a guided flow, then hands off to the proven scan/drive controls.

## How to turn it on

Append `?kiosk=1` to the slipstream URL:

```
https://<codespace>-3000.app.github.dev/slipstream/?kiosk=1
```

It is **opt-in** so the live class page is untouched. When set, a full-screen
overlay appears on load; everything behind it is the normal page, revealed once
setup finishes (or the student taps **Skip**).

## Flow

1. **Name** — one text field. Enter advances.
2. **Pick your car** — a grid of every known model plus **Unidentified**. Each
   tile shows the model-agnostic `carBadge` glyph (car or truck silhouette) so
   identification is visual, not just text. Any car type works; "Unidentified"
   is a first-class choice for cars whose model the adapter doesn't report.
3. **Your color** — swatches from `TEAM_COLORS`; marks the car on the
   leaderboard and projector.
4. **Connect** — a summary badge, then one big **Connect my car** button
   (Web Bluetooth) or **Use a practice car** (simulated). On success the overlay
   closes and the normal page takes over for scan + drive.

## Design decisions

- **Reuse, don't reimplement.** Connect calls the existing `$('connect')`
  handler (full tested BLE flow); practice calls `$('addSim')`. Choices are then
  applied through the car card's own validated inputs (`model.onchange`,
  `studentName.oninput`, `color.onchange`) via `cards.get(driver)` — no parallel
  code path that could drift from the real one.
- **Any car type.** Identity is `carBadge(model, …)`, which renders a sensible
  badge for every model id including 0/unknown. No assumption of big-truck
  hardware.
- **Fail soft.** No Bluetooth → the connect button explains and points to the
  practice car. A cancelled picker leaves the student on the connect step to
  retry.
- **No new served files.** The flow is markup in `index.html`, styles in
  `style.css`, and a controller block in `app.mjs`; it reuses `carBadge`, which
  is already in the server allowlist.

## Tests

Gated off without `?kiosk=1`, so existing `host.test.mjs` coverage is
unaffected (123 pass). Full slipstream suite 599 pass; platform 55 pass,
including the asset-graph guard (no new modules to allowlist).

## Post-kiosk drive mode

Once the lobby hands off (a car connected or a practice car added), the page
enters a stripped-down **drive mode** (`body[data-kiosk-drive="1"]`, styles in
`style.css`). It hides everything a just-onboarded student doesn't need —
connection settings, the circuit builder, the phone-setup copy, the whole
right-hand side panel (grid, classroom data, live checks), the student intro, the
challenge panel, the workspace switch and the add-car/simulate buttons — and
collapses the layout to a single column: a slimmed car card with big
throttle/left/right, the scan control, Start driving, STOP, and the map. `#connect`
stays available so a dropped car can reconnect. Tapping **Skip** in the lobby
leaves drive mode off and shows the normal page.

## Autonomous driving from the kiosk view

The simplified view can also launch self-driving, so a kiosk student never has to
switch to Advanced:
- Each car card gains an **Auto-drive** button beside Drive here / Phone-QR. It
  sets the car's control to Autonomous through the same tested `control.onchange`
  path the other buttons use.
- A **"Let the car drive itself"** section carries a touch-friendly Calm → Cruise
  → Spirited → Race → Crazy level picker. It and the Advanced `#autonomyLevel`
  select are kept in sync against one source of truth (`game.autonomyLevel`), and
  the choice persists.
- Flow: Auto-drive on the car → Scan the track → pick a level → Start driving.
  The 3-second countdown arms the computer and the car cruises straights, slows
  for curves and weaves lanes to the level. STOP halts it. Levels are still
  bounded by the speed ceiling and each car's cap.

## Not the default yet

While the class is live it stays opt-in. Making it the student default (serving
the kiosk at `/slipstream/` without the flag) is a one-line change once it's been
tried on the floor.
