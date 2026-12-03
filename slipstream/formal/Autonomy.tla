-------------------------------- MODULE Autonomy --------------------------------
(***************************************************************************)
(* Formal model (Level 2) of the Slipstream autonomy controller's per-car  *)
(* safety envelope — the regions and invariants in                         *)
(* review/AUTONOMY-DESIGN.md. Speeds and distances are abstracted to small  *)
(* domains so TLC can check the whole state space. The environment chooses  *)
(* a fresh observation each step; the controller reacts deterministically,  *)
(* mirroring slipstream/autonomy.mjs. Multi-car is the product of this      *)
(* per-car machine plus the shared pit (INV-6); this module checks one car. *)
(***************************************************************************)
EXTENDS Naturals

CONSTANTS Cap, Curve, StraightMargin, LaneMargin, MaxSection
ASSUME Cap \in Nat /\ Curve \in Nat /\ Curve <= Cap
       /\ StraightMargin \in Nat /\ LaneMargin \in Nat /\ MaxSection \in Nat

VARIABLES phase, armed, speed, laneIssued, lastLaneSection,
          connected, ready, located, fresh, safeClear, offTrack,
          onStraight, remaining, sectionVisit

obsVars == << connected, ready, located, fresh, safeClear, offTrack,
              onStraight, remaining, sectionVisit >>
vars == << phase, armed, speed, laneIssued, lastLaneSection >> \o obsVars

Phases == {"Idle","Armed","Acquire","Cruise","CurveSlow","LaneChange","Pit"}
Dist == 0..(LaneMargin + 1)
Sect == 0..MaxSection

Safe  == connected  /\ ready  /\ (~offTrack)  /\ safeClear
SafeP == connected' /\ ready' /\ (~offTrack') /\ safeClear'
StraightMargOK == onStraight' /\ remaining' >= StraightMargin
LaneMargOK     == onStraight' /\ remaining' >= LaneMargin

TypeOK ==
  /\ phase \in Phases /\ armed \in BOOLEAN /\ speed \in 0..Cap
  /\ laneIssued \in BOOLEAN /\ lastLaneSection \in Sect
  /\ connected \in BOOLEAN /\ ready \in BOOLEAN /\ located \in BOOLEAN
  /\ fresh \in BOOLEAN /\ safeClear \in BOOLEAN /\ offTrack \in BOOLEAN
  /\ onStraight \in BOOLEAN /\ remaining \in Dist /\ sectionVisit \in Sect

Init ==
  /\ phase = "Idle" /\ armed = FALSE /\ speed = 0 /\ laneIssued = FALSE /\ lastLaneSection = 0
  /\ connected = FALSE /\ ready = FALSE /\ located = FALSE /\ fresh = FALSE
  /\ safeClear = TRUE /\ offTrack = FALSE /\ onStraight = FALSE /\ remaining = 0 /\ sectionVisit = 0

(* The environment picks any new observation. *)
ObsNext ==
  /\ connected' \in BOOLEAN /\ ready' \in BOOLEAN /\ located' \in BOOLEAN
  /\ fresh' \in BOOLEAN /\ safeClear' \in BOOLEAN /\ offTrack' \in BOOLEAN
  /\ onStraight' \in BOOLEAN /\ remaining' \in Dist /\ sectionVisit' \in Sect

(* The controller reacts to the new observation (primed). Mirrors autonomy.mjs. *)
Control ==
  IF ~SafeP
    THEN /\ phase' = "Pit" /\ armed' = FALSE /\ speed' = 0
         /\ laneIssued' = FALSE /\ lastLaneSection' = 0
  ELSE IF ~armed
    THEN \/ (phase' = "Idle"  /\ armed' = FALSE /\ speed' = 0 /\ laneIssued' = FALSE /\ lastLaneSection' = lastLaneSection)
         \/ (phase' = "Armed" /\ armed' = TRUE  /\ speed' = 0 /\ laneIssued' = FALSE /\ lastLaneSection' = 0)  \* operator arms when safe+stopped
  ELSE IF (~located' \/ ~fresh')
    THEN /\ phase' = "Acquire" /\ armed' = TRUE /\ speed' = Curve
         /\ laneIssued' = FALSE /\ lastLaneSection' = lastLaneSection
  ELSE
    LET sp     == IF StraightMargOK THEN Cap ELSE Curve
        doLane == LaneMargOK /\ sp > 0 /\ (sectionVisit' # lastLaneSection)
    IN /\ speed' = sp
       /\ armed' = TRUE
       /\ laneIssued' = doLane
       /\ lastLaneSection' = IF doLane THEN sectionVisit' ELSE lastLaneSection
       /\ phase' = IF doLane THEN "LaneChange"
                   ELSE IF StraightMargOK THEN "Cruise" ELSE "CurveSlow"

Next == ObsNext /\ Control
Spec == Init /\ [][Next]_vars

(***************************************************************************)
(* Safety invariants (INVARIANT in the .cfg). Checked on every state.      *)
(***************************************************************************)
INV4_SpeedCap     == speed <= Cap
INV6_CurveSpeed   == (~(onStraight /\ remaining >= StraightMargin)) => speed <= Curve
INV1_LaneGate     == laneIssued =>
                       (located /\ fresh /\ speed > 0 /\ safeClear /\ connected /\ ready
                        /\ ~offTrack /\ onStraight /\ remaining >= LaneMargin)
INV2_UnsafeStops  == (~Safe) => (speed = 0 /\ ~armed /\ phase = "Pit")
INV7_NoLaneUnsafe == (~Safe) => (laneIssued = FALSE)

Safety == TypeOK /\ INV4_SpeedCap /\ INV6_CurveSpeed /\ INV1_LaneGate /\ INV2_UnsafeStops /\ INV7_NoLaneUnsafe
=============================================================================
