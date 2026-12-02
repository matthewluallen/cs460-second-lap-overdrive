# Slipstream student step-through + multi-car concurrency

2 December 2026. A guide each student follows to operate **independently** (their own
car) and **together** (shared board and racing), plus the technical race conditions to
know with many students and cars.

Live URL (set the port Public): `/slipstream/` on the class server. Projector:
`/slipstream/projector.html?class=<code>`. Replay: `/slipstream/replay.html`.

## Each student, step by step

1. **Open the page** in **desktop Chrome or Edge** (Web Bluetooth is not in Safari,
   Firefox, or mobile). Stand next to your car.
2. **Enter your name** in the Driver box. This names your car everywhere (grid, map,
   leaderboard).
3. **Pick your car model**, then **Connect** and choose *your* car in the Bluetooth
   dialog. If your car doesn't appear or says "already connected," it's held by another
   tab — close other tabs or power-cycle the car, then retry.
4. **Scan the track**: drive a slow lap so the map builds; confirm the circuit appears.
5. **Test STOP** before anything fast: press STOP / brake and confirm the car halts.
6. **Set the class code** (everyone uses the same one, e.g. `cs460`) so you appear on
   the projector and class leaderboard.

### Independent testing (do these in order)
7. **Forward at 300 mm/s** — drive straight; confirm it follows the track.
8. **Steering at 300** — let the Computer steer, then try one lane change yourself.
9. **Curve assist + speed** — turn on Curve assist; raise your car's max speed 300 → 350
   → 400 one step at a time. Stop at the first off-track or telemetry stop — that's your
   car's real top speed.
10. **Log what you see** in the Classroom panel (stage + outcome + notes). **Export** at
    the end and send it in.

## Operating together

- **Shared board / leaderboard:** everyone on the same class code appears live on the
  projector with name, color, lap count and best lap. This works even though each of you
  runs your own car on your own laptop.
- **Racing (up to 4 cars on one track):** put up to four cars on the same physical track
  and start together. **Important:** when each car is driven from its own laptop, the
  software does **not** coordinate between cars — it can't see the others — so avoiding
  collisions is **your** job: agree on starting lanes, stagger your starts, and each
  driver watches and STOPs their own car. For a *managed* race where the computer keeps
  cars apart, one laptop drives all the cars (ask the instructor); then the app's lane
  and collision logic applies.
- **Solo speed lap** anytime: pick Solo and chase your best lap; it still shows on the
  board.

## Technical race conditions (with many students and cars)

1. **One car ↔ one browser (Bluetooth).** A car accepts exactly one connection. Two
   people cannot drive the same car; a car held by a dead tab won't reconnect until it's
   released (close the tab or power-cycle). Always connect *your own* car, named.
2. **No cross-car coordination between independent laptops.** Each laptop only knows its
   own car, so there is no automatic collision avoidance or lane arbitration across
   students on a shared track, and one student's STOP stops only their car. Coordinate
   manually, or use a single managed host for a conflict-aware race.
3. **Board identity is collision-free.** Real cars are keyed by their unique Bluetooth
   id; simulator/no-id cars are namespaced by a per-browser id, so two students' sim cars
   no longer overwrite each other. Duplicate *names* still look alike — use a last
   initial.
4. **The shared board is race-safe by design.** The server is single-threaded (Node),
   so each report POST and projector GET runs to completion atomically; the board is
   keyed per car and pruned by TTL on write. Concurrent reports from different cars never
   corrupt each other, and only one browser ever writes a given car.
5. **Independent maps are fine.** Each student scans their own map; positions are
   normalized to 0–1 around the loop, so the shared ring stays consistent. Exact geometry
   may differ slightly between scans — not a correctness problem for standings.
6. **Self-healing staleness.** If a tab backgrounds or the network blips, that car stops
   reporting and drops off the board after ~6 s, then reappears when it resumes.
7. **Capacity and idle-suspend.** One small server easily handles dozens of 1.5 s polls.
   But the Codespace idle-suspends after ~30 minutes of no activity, which would drop
   everyone — keep the projector tab (which polls) open to hold it awake.
8. **Phone-as-controller (optional) uses the relay.** If you drive from a phone instead
   of the laptop, the phone joins your car's room by the QR/host code and needs the
   laptop's approval; that path caps at 8 players per room. Driving from the laptop needs
   none of this.

## Honest limits

Everything above is software behavior and telemetry; a reading is never proof a car
physically did something — eyes on the car decide. Higher speeds, phone steering and
multi-car racing are code-complete and should be trialed in small, supervised steps.
